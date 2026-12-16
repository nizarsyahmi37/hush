//! Sealed periodic call auction for tokenized stocks.
//!
//! Base layer (Solana): market config, SPL custody vaults, deposits, withdrawals.
//! Private Ephemeral Rollup (TEE): the sealed Book, each Trader's balances, and the
//! public Tape. A Hydra crank calls `clear_batch` every `interval_slots`; each batch
//! clears at one uniform price. Only clearing prints (and, at session end, final
//! trader balances) are committed back to Solana.

use anchor_lang::prelude::*;
use anchor_lang::solana_program::sysvar::SysvarId;
use anchor_lang::system_program::{transfer, Transfer};
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer as SplTransfer};
use ephemeral_rollups_sdk::access_control::instructions::{
    CloseEphemeralPermissionCpi, CreateEphemeralPermissionCpi,
};
use ephemeral_rollups_sdk::access_control::structs::{
    EphemeralMembersArgs, EphemeralPermission, Member, AUTHORITY_FLAG, PERMISSION_SEED,
    TX_BALANCES_FLAG, TX_LOGS_FLAG, TX_MESSAGE_FLAG,
};
use ephemeral_rollups_sdk::anchor::{commit, delegate, ephemeral};
use ephemeral_rollups_sdk::consts::{MAGIC_ACCOUNT_VAULT_ID, MAGIC_PROGRAM_ID, PERMISSION_PROGRAM_ID};
use ephemeral_rollups_sdk::cpi::DelegateConfig;
use ephemeral_rollups_sdk::crank::hydra::{
    ephemeral as hydra_cpi, find_ephemeral_crank_pda, require_hydra_crank, CreateArgs,
};
use ephemeral_rollups_sdk::ephem::MagicIntentBundleBuilder;
use ephemeral_rollups_sdk::ephemeral_accounts::rent as ephemeral_rent;
use hydra_api::instruction::{SchedMeta, ScheduledIx};
use hydra_api::state::{crank_account_size, region_len_for};
use session_keys::{session_auth_or, Session, SessionError, SessionTokenV2};

pub mod clearing;
pub mod error;
pub mod state;

use error::AuctionError;
use state::*;

declare_id!("9mhtVfX7pJjgzdW7AUyw95kySVxuqfCE8eLvNKoVC1jj");

pub const MARKET_SEED: &[u8] = b"market";
pub const BOOK_SEED: &[u8] = b"book";
pub const TAPE_SEED: &[u8] = b"tape";
pub const TRADER_SEED: &[u8] = b"trader";

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct InitMarketArgs {
    pub lot_size: u64,
    pub tick_size: u64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct StartSessionArgs {
    /// Crank seed; the crank PDA is `[b"crank", book, seed]` under Hydra.
    pub seed: [u8; 32],
    /// ER slots between batches.
    pub interval_slots: u64,
    /// Batches in this session (the crank's `remaining`).
    pub session_batches: u64,
}

#[ephemeral]
#[program]
pub mod batch_auction {
    use super::*;

    // ───────────────────────────── Base layer ─────────────────────────────

    /// Create the market, its custody vaults, the Book and the Tape. Pre-funds the
    /// Book so that on the ER it can pay its ephemeral permission rent and the
    /// Hydra crank's ephemeral rent (the user's wallet cannot pay there).
    pub fn init_market(ctx: Context<InitMarket>, args: InitMarketArgs) -> Result<()> {
        require!(args.lot_size > 0 && args.tick_size > 0, AuctionError::InvalidParams);

        let market = &mut ctx.accounts.market;
        market.authority = ctx.accounts.authority.key();
        market.base_mint = ctx.accounts.base_mint.key();
        market.quote_mint = ctx.accounts.quote_mint.key();
        market.base_vault = ctx.accounts.base_vault.key();
        market.quote_vault = ctx.accounts.quote_vault.key();
        market.book = ctx.accounts.book.key();
        market.tape = ctx.accounts.tape.key();
        market.lot_size = args.lot_size;
        market.tick_size = args.tick_size;
        market.bump = ctx.bumps.market;

        {
            let mut book = ctx.accounts.book.load_init()?;
            book.market = market.key();
            book.authority = market.authority;
            book.tape = ctx.accounts.tape.key();
            book.lot_size = args.lot_size;
            book.tick_size = args.tick_size;
            book.status = SESSION_IDLE;
            book.bump = ctx.bumps.book;
        }

        let tape = &mut ctx.accounts.tape;
        tape.market = market.key();
        tape.bump = ctx.bumps.tape;

        let (metas, data) = scheduled_clear_batch(&ctx.accounts.book.key(), &ctx.accounts.tape.key());
        let sponsor_rent = ephemeral_rent(EphemeralPermission::size_of(0) as u32)
            + ephemeral_rent(crank_account_size(region_len_for(metas.len(), data.len())) as u32);
        transfer(
            CpiContext::new(
                ctx.accounts.system_program.key(),
                Transfer {
                    from: ctx.accounts.authority.to_account_info(),
                    to: ctx.accounts.book.to_account_info(),
                },
            ),
            sponsor_rent,
        )?;
        Ok(())
    }

    /// Open a trader account and pre-fund it for its owner-only ephemeral permission.
    pub fn open_trader(ctx: Context<OpenTrader>) -> Result<()> {
        let trader = &mut ctx.accounts.trader;
        trader.market = ctx.accounts.market.key();
        trader.owner = ctx.accounts.owner.key();
        trader.bump = ctx.bumps.trader;
        transfer(
            CpiContext::new(
                ctx.accounts.system_program.key(),
                Transfer {
                    from: ctx.accounts.owner.to_account_info(),
                    to: ctx.accounts.trader.to_account_info(),
                },
            ),
            ephemeral_rent(EphemeralPermission::size_of(1) as u32),
        )?;
        Ok(())
    }

    /// Move SPL tokens into the market vaults. Only possible while the Trader is
    /// undelegated: a delegated Trader is owned by the Delegation Program on Solana,
    /// so `Account<Trader>` rejects it.
    pub fn deposit(ctx: Context<Deposit>, base_amount: u64, quote_amount: u64) -> Result<()> {
        if base_amount > 0 {
            token::transfer(
                CpiContext::new(
                    ctx.accounts.token_program.key(),
                    SplTransfer {
                        from: ctx.accounts.owner_base.to_account_info(),
                        to: ctx.accounts.base_vault.to_account_info(),
                        authority: ctx.accounts.owner.to_account_info(),
                    },
                ),
                base_amount,
            )?;
        }
        if quote_amount > 0 {
            token::transfer(
                CpiContext::new(
                    ctx.accounts.token_program.key(),
                    SplTransfer {
                        from: ctx.accounts.owner_quote.to_account_info(),
                        to: ctx.accounts.quote_vault.to_account_info(),
                        authority: ctx.accounts.owner.to_account_info(),
                    },
                ),
                quote_amount,
            )?;
        }
        let trader = &mut ctx.accounts.trader;
        trader.free_base = trader.free_base.checked_add(base_amount).ok_or(AuctionError::Overflow)?;
        trader.free_quote = trader.free_quote.checked_add(quote_amount).ok_or(AuctionError::Overflow)?;
        Ok(())
    }

    /// Withdraw free balances (as committed back from the ER) to the owner's ATAs.
    pub fn withdraw(ctx: Context<Withdraw>, base_amount: u64, quote_amount: u64) -> Result<()> {
        let trader = &mut ctx.accounts.trader;
        require!(trader.open_orders == 0, AuctionError::OrdersOutstanding);
        trader.free_base = trader.free_base.checked_sub(base_amount).ok_or(AuctionError::InsufficientFunds)?;
        trader.free_quote = trader.free_quote.checked_sub(quote_amount).ok_or(AuctionError::InsufficientFunds)?;

        let market = &ctx.accounts.market;
        let seeds: &[&[u8]] = &[
            MARKET_SEED,
            market.base_mint.as_ref(),
            market.quote_mint.as_ref(),
            market.authority.as_ref(),
            &[market.bump],
        ];
        if base_amount > 0 {
            token::transfer(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.key(),
                    SplTransfer {
                        from: ctx.accounts.base_vault.to_account_info(),
                        to: ctx.accounts.owner_base.to_account_info(),
                        authority: ctx.accounts.market.to_account_info(),
                    },
                    &[seeds],
                ),
                base_amount,
            )?;
        }
        if quote_amount > 0 {
            token::transfer(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.key(),
                    SplTransfer {
                        from: ctx.accounts.quote_vault.to_account_info(),
                        to: ctx.accounts.owner_quote.to_account_info(),
                        authority: ctx.accounts.market.to_account_info(),
                    },
                    &[seeds],
                ),
                quote_amount,
            )?;
        }
        Ok(())
    }

    /// Start a new session after the previous one was undelegated (base layer).
    pub fn reopen_book(ctx: Context<ReopenBook>) -> Result<()> {
        let mut book = ctx.accounts.book.load_mut()?;
        require!(book.status == SESSION_CLOSED, AuctionError::WrongSessionState);
        require!(book.used_slots == 0, AuctionError::OrdersOutstanding);
        book.status = SESSION_IDLE;
        book.batch_no = 0;
        book.crank = Pubkey::default();
        Ok(())
    }

    /// Delegate the Book to the Private ER. Pass the TEE validator as `validator`.
    pub fn delegate_book(ctx: Context<DelegateBook>) -> Result<()> {
        let market = ctx.accounts.market.key();
        ctx.accounts.delegate_book(
            &ctx.accounts.authority,
            &[BOOK_SEED, market.as_ref()],
            DelegateConfig {
                validator: ctx.accounts.validator.as_ref().map(|v| v.key()),
                ..Default::default()
            },
        )?;
        Ok(())
    }

    /// Delegate the Tape to the same validator as the Book.
    pub fn delegate_tape(ctx: Context<DelegateTape>) -> Result<()> {
        let market = ctx.accounts.market.key();
        ctx.accounts.delegate_tape(
            &ctx.accounts.authority,
            &[TAPE_SEED, market.as_ref()],
            DelegateConfig {
                validator: ctx.accounts.validator.as_ref().map(|v| v.key()),
                ..Default::default()
            },
        )?;
        Ok(())
    }

    /// Delegate the caller's Trader account to the same validator as the Book.
    pub fn delegate_trader(ctx: Context<DelegateTrader>) -> Result<()> {
        let market = ctx.accounts.market.key();
        let owner = ctx.accounts.owner.key();
        ctx.accounts.delegate_trader(
            &ctx.accounts.owner,
            &[TRADER_SEED, market.as_ref(), owner.as_ref()],
            DelegateConfig {
                validator: ctx.accounts.validator.as_ref().map(|v| v.key()),
                ..Default::default()
            },
        )?;
        Ok(())
    }

    // ─────────────────────── Private Ephemeral Rollup ───────────────────────

    /// Seal the Book (permission with no members) and create the Hydra crank that
    /// runs `clear_batch` every `interval_slots` for `session_batches` batches.
    pub fn start_session(ctx: Context<StartSession>, args: StartSessionArgs) -> Result<()> {
        require!(args.interval_slots > 0 && args.session_batches > 0, AuctionError::InvalidParams);
        // Read what we need, then release the borrow before CPIs touch the Book.
        let (market, bump) = {
            let book = ctx.accounts.book.load()?;
            require!(book.status == SESSION_IDLE, AuctionError::WrongSessionState);
            (book.market, book.bump)
        };
        let book_seeds: &[&[u8]] = &[BOOK_SEED, market.as_ref(), &[bump]];

        // 1. Seal: private, no members. Idempotent for client retries.
        let permission = ctx.accounts.book_permission.to_account_info();
        if !(permission.owner == &PERMISSION_PROGRAM_ID && !permission.data_is_empty()) {
            CreateEphemeralPermissionCpi {
                payer: ctx.accounts.book.to_account_info(),
                permissioned_account: ctx.accounts.book.to_account_info(),
                permission,
                vault: ctx.accounts.vault.to_account_info(),
                magic_program: ctx.accounts.magic_program.to_account_info(),
                permission_program: ctx.accounts.permission_program.to_account_info(),
                args: EphemeralMembersArgs { is_private: true, members: vec![] },
            }
            .invoke_signed(&[book_seeds])?;
        }

        // 2. Crank, sponsored by the delegated Book.
        let (expected_crank, _) =
            find_ephemeral_crank_pda(&ctx.accounts.book.key().to_bytes(), &args.seed);
        require_keys_eq!(
            ctx.accounts.crank.key(),
            Pubkey::new_from_array(expected_crank.to_bytes()),
            AuctionError::WrongCrank
        );
        let (metas, data) = scheduled_clear_batch(&ctx.accounts.book.key(), &ctx.accounts.tape.key());
        hydra_cpi::create(
            &ctx.accounts.book.to_account_info(),
            &ctx.accounts.crank.to_account_info(),
            &ctx.accounts.vault.to_account_info(),
            &ctx.accounts.magic_program.to_account_info(),
            &CreateArgs {
                seed: args.seed,
                authority: ctx.accounts.authority.key().to_bytes(),
                start_slot: Clock::get()?.slot + args.interval_slots,
                interval_slots: args.interval_slots,
                remaining: args.session_batches,
                priority_tip: 0,
                cu_limit: 0,
                scheduled: &[ScheduledIx {
                    program_id: crate::ID.to_bytes(),
                    metas: &metas,
                    data: &data,
                }],
            },
            &[book_seeds],
        )?;

        let mut book = ctx.accounts.book.load_mut()?;
        book.crank = ctx.accounts.crank.key();
        book.interval_slots = args.interval_slots;
        book.session_batches = args.session_batches;
        book.batch_no = 0;
        book.status = SESSION_LIVE;
        Ok(())
    }

    /// Make the caller's Trader readable only by its owner. Required before trading.
    pub fn init_trader_permission(ctx: Context<TraderPermission>) -> Result<()> {
        let permission = ctx.accounts.permission.to_account_info();
        if !(permission.owner == &PERMISSION_PROGRAM_ID && !permission.data_is_empty()) {
            let trader = &ctx.accounts.trader;
            let seeds: &[&[u8]] = &[TRADER_SEED, trader.market.as_ref(), trader.owner.as_ref(), &[trader.bump]];
            CreateEphemeralPermissionCpi {
                payer: ctx.accounts.trader.to_account_info(),
                permissioned_account: ctx.accounts.trader.to_account_info(),
                permission,
                vault: ctx.accounts.vault.to_account_info(),
                magic_program: ctx.accounts.magic_program.to_account_info(),
                permission_program: ctx.accounts.permission_program.to_account_info(),
                args: EphemeralMembersArgs {
                    is_private: true,
                    members: vec![Member {
                        flags: AUTHORITY_FLAG | TX_LOGS_FLAG | TX_MESSAGE_FLAG | TX_BALANCES_FLAG,
                        pubkey: ctx.accounts.owner.key(),
                    }],
                },
            }
            .invoke_signed(&[seeds])?;
        }
        ctx.accounts.trader.private = true;
        Ok(())
    }

    /// Submit a sealed limit order. Funds are locked at the limit price; any price
    /// improvement is returned on claim. Signed by the owner or their session key.
    #[session_auth_or(
        ctx.accounts.trader.owner == ctx.accounts.signer.key(),
        SessionError::InvalidToken
    )]
    pub fn place_order(
        ctx: Context<PlaceOrder>,
        side: u8,
        price_ticks: u64,
        qty_lots: u64,
        ttl_batches: u64,
    ) -> Result<()> {
        let mut book = ctx.accounts.book.load_mut()?;
        let trader = &mut ctx.accounts.trader;
        require!(book.status == SESSION_LIVE, AuctionError::WrongSessionState);
        require!(trader.private, AuctionError::TraderNotPrivate);
        require!(price_ticks > 0 && qty_lots > 0 && ttl_batches > 0, AuctionError::InvalidParams);
        require!(side == SIDE_BID || side == SIDE_ASK, AuctionError::InvalidParams);

        let locked = if side == SIDE_BID {
            let q = qty_lots
                .checked_mul(price_ticks)
                .and_then(|v| v.checked_mul(book.tick_size))
                .ok_or(AuctionError::Overflow)?;
            trader.free_quote = trader.free_quote.checked_sub(q).ok_or(AuctionError::InsufficientFunds)?;
            q
        } else {
            let b = qty_lots.checked_mul(book.lot_size).ok_or(AuctionError::Overflow)?;
            trader.free_base = trader.free_base.checked_sub(b).ok_or(AuctionError::InsufficientFunds)?;
            b
        };

        let slot = book
            .orders
            .iter()
            .position(|o| o.status == ORDER_EMPTY)
            .ok_or(AuctionError::BookFull)?;
        let receipt_idx = trader
            .receipts
            .iter()
            .position(|r| !r.used)
            .ok_or(AuctionError::TooManyOrders)?;
        let seq = book.next_seq;
        let expires = book
            .batch_no
            .checked_add(ttl_batches)
            .ok_or(AuctionError::Overflow)?
            .min(book.session_batches);
        book.orders[slot] = Order {
            owner: trader.owner,
            price_ticks,
            qty_lots,
            filled_lots: 0,
            locked,
            settled_quote: 0,
            expires_after_batch: expires,
            seq,
            side,
            status: ORDER_OPEN,
            _pad: [0; 6],
        };
        book.next_seq = seq + 1;
        book.open_orders += 1;
        book.used_slots += 1;
        trader.open_orders += 1;
        trader.receipts[receipt_idx] = Receipt {
            used: true,
            slot: slot as u8,
            side,
            status: ORDER_OPEN,
            seq,
            price_ticks,
            qty_lots,
            filled_lots: 0,
            settled_quote: 0,
        };
        emit!(OrderAccepted { slot: slot as u8 });
        Ok(())
    }

    /// Withdraw an open order before its next batch. Funds come back on `claim`.
    #[session_auth_or(
        ctx.accounts.trader.owner == ctx.accounts.signer.key(),
        SessionError::InvalidToken
    )]
    pub fn cancel_order(ctx: Context<OwnOrder>, slot: u8) -> Result<()> {
        let mut book = ctx.accounts.book.load_mut()?;
        let o = book.orders.get_mut(slot as usize).ok_or(AuctionError::InvalidParams)?;
        require_keys_eq!(o.owner, ctx.accounts.trader.owner, AuctionError::NotOrderOwner);
        require!(o.status == ORDER_OPEN, AuctionError::OrderNotOpen);
        o.status = ORDER_DONE;
        book.open_orders -= 1;
        Ok(())
    }

    /// Credit fills and unused locked funds of a finished order to the Trader,
    /// then zero the slot so nothing about it can reach Solana.
    #[session_auth_or(
        ctx.accounts.trader.owner == ctx.accounts.signer.key(),
        SessionError::InvalidToken
    )]
    pub fn claim(ctx: Context<OwnOrder>, slot: u8) -> Result<()> {
        let mut book = ctx.accounts.book.load_mut()?;
        settle_slot(&mut book, &mut ctx.accounts.trader, slot)
    }

    /// After the session's last batch, the market authority settles every order a
    /// trader left unclaimed, crediting that trader's own account (never the
    /// authority's), so the book can be scrubbed and undelegated. The authority
    /// still cannot read the book: it finds traders from public deposit txs.
    pub fn force_claim_all(ctx: Context<ForceClaim>) -> Result<()> {
        let mut book = ctx.accounts.book.load_mut()?;
        require!(book.status == SESSION_CLOSED, AuctionError::WrongSessionState);
        let owner = ctx.accounts.trader.owner;
        for slot in 0..MAX_ORDERS {
            let o = &book.orders[slot];
            if o.status == ORDER_DONE && o.owner == owner {
                settle_slot(&mut book, &mut ctx.accounts.trader, slot as u8)?;
            }
        }
        Ok(())
    }

    /// Copy the caller's own order status from the sealed book into their
    /// owner-only Trader receipts. Reveals nothing about anyone else's orders.
    #[session_auth_or(
        ctx.accounts.trader.owner == ctx.accounts.signer.key(),
        SessionError::InvalidToken
    )]
    pub fn sync_receipts(ctx: Context<OwnOrder>) -> Result<()> {
        let book = ctx.accounts.book.load()?;
        let trader = &mut ctx.accounts.trader;
        let owner = trader.owner;
        for r in trader.receipts.iter_mut().filter(|r| r.used) {
            let o = &book.orders[r.slot as usize];
            if o.owner == owner && o.seq == r.seq && o.status != ORDER_EMPTY {
                r.status = o.status;
                r.filled_lots = o.filled_lots;
                r.settled_quote = o.settled_quote;
            }
        }
        Ok(())
    }

    /// One batch. Callable only as instruction 0 of this book's Hydra crank.
    pub fn clear_batch(ctx: Context<ClearBatch>) -> Result<()> {
        let crank = ctx.accounts.book.load()?.crank;
        require_hydra_crank(&ctx.accounts.instructions_sysvar.to_account_info(), &crank, 0)?;
        let mut book = ctx.accounts.book.load_mut()?;
        let tape = &mut ctx.accounts.tape;
        // Idempotent: late or extra triggers after the session do nothing.
        if book.status != SESSION_LIVE {
            return Ok(());
        }
        let batch = book.batch_no + 1;
        let tick_size = book.tick_size;
        let result = clearing::run_batch(&mut book.orders, tape.last_price_ticks, tick_size)
            .ok_or(AuctionError::Overflow)?;

        let last_batch = batch >= book.session_batches;
        let mut open = 0u16;
        for o in book.orders.iter_mut() {
            if o.status == ORDER_OPEN && (o.expires_after_batch <= batch || last_batch) {
                o.status = ORDER_DONE;
            }
            if o.status == ORDER_OPEN {
                open += 1;
            }
        }
        book.open_orders = open;
        book.batch_no = batch;
        if last_batch {
            book.status = SESSION_CLOSED;
        }

        tape.batch_no = batch;
        if result.volume_lots > 0 {
            tape.last_price_ticks = result.price_ticks;
            let head = tape.head as usize % TAPE_LEN;
            tape.prints[head] = Print {
                batch_no: batch,
                price_ticks: result.price_ticks,
                volume_lots: result.volume_lots,
                slot: Clock::get()?.slot,
            };
            tape.head = ((head + 1) % TAPE_LEN) as u8;
        }
        emit!(BatchCleared {
            batch_no: batch,
            price_ticks: result.price_ticks,
            volume_lots: result.volume_lots,
        });
        Ok(())
    }

    /// Commit the public Tape to Solana without undelegating (anyone may call).
    /// Capped below the validator's 10-plain-commit limit per delegation.
    pub fn checkpoint_tape(ctx: Context<CheckpointTape>) -> Result<()> {
        let tape = &mut ctx.accounts.tape;
        require!(tape.checkpoints < MAX_TAPE_CHECKPOINTS, AuctionError::CheckpointLimit);
        tape.checkpoints += 1;
        tape.exit(&crate::ID)?;
        MagicIntentBundleBuilder::new(
            ctx.accounts.payer.to_account_info(),
            ctx.accounts.magic_context.to_account_info(),
            ctx.accounts.magic_program.to_account_info(),
        )
        .commit(&[ctx.accounts.tape.to_account_info()])
        .build_and_invoke()?;
        Ok(())
    }

    /// Owner leaves the session: close the private permission and commit +
    /// undelegate the Trader so its final balances can be withdrawn on Solana.
    pub fn close_trader_session(ctx: Context<CloseTraderSession>) -> Result<()> {
        require!(ctx.accounts.trader.open_orders == 0, AuctionError::OrdersOutstanding);
        let trader = &ctx.accounts.trader;
        let seeds: &[&[u8]] = &[TRADER_SEED, trader.market.as_ref(), trader.owner.as_ref(), &[trader.bump]];
        let permission = ctx.accounts.permission.to_account_info();
        if permission.owner == &PERMISSION_PROGRAM_ID && !permission.data_is_empty() {
            CloseEphemeralPermissionCpi {
                payer: ctx.accounts.trader.to_account_info(),
                permissioned_account: ctx.accounts.trader.to_account_info(),
                permission,
                vault: ctx.accounts.vault.to_account_info(),
                magic_program: ctx.accounts.magic_program.to_account_info(),
                permission_program: ctx.accounts.permission_program.to_account_info(),
                authority: ctx.accounts.trader.to_account_info(),
                authority_is_signer: false,
            }
            .invoke_signed(&[seeds])?;
        }
        ctx.accounts.trader.private = false;
        ctx.accounts.trader.exit(&crate::ID)?;
        MagicIntentBundleBuilder::new(
            ctx.accounts.owner.to_account_info(),
            ctx.accounts.magic_context.to_account_info(),
            ctx.accounts.magic_program.to_account_info(),
        )
        .commit_and_undelegate(&[ctx.accounts.trader.to_account_info()])
        .build_and_invoke()?;
        Ok(())
    }

    /// End of session: requires every order slot claimed (book is all zeroes),
    /// closes the Book permission and commits + undelegates Book and Tape.
    pub fn end_session(ctx: Context<EndSession>) -> Result<()> {
        let (market, bump) = {
            let book = ctx.accounts.book.load()?;
            require!(book.status == SESSION_CLOSED, AuctionError::WrongSessionState);
            // Every slot claimed => the order array is all zeroes, so the commit
            // below publishes no order data.
            require!(book.used_slots == 0, AuctionError::OrdersOutstanding);
            (book.market, book.bump)
        };
        let book_seeds: &[&[u8]] = &[BOOK_SEED, market.as_ref(), &[bump]];
        let permission = ctx.accounts.book_permission.to_account_info();
        if permission.owner == &PERMISSION_PROGRAM_ID && !permission.data_is_empty() {
            CloseEphemeralPermissionCpi {
                payer: ctx.accounts.book.to_account_info(),
                permissioned_account: ctx.accounts.book.to_account_info(),
                permission,
                vault: ctx.accounts.vault.to_account_info(),
                magic_program: ctx.accounts.magic_program.to_account_info(),
                permission_program: ctx.accounts.permission_program.to_account_info(),
                authority: ctx.accounts.book.to_account_info(),
                authority_is_signer: false,
            }
            .invoke_signed(&[book_seeds])?;
        }
        ctx.accounts.tape.exit(&crate::ID)?;
        MagicIntentBundleBuilder::new(
            ctx.accounts.authority.to_account_info(),
            ctx.accounts.magic_context.to_account_info(),
            ctx.accounts.magic_program.to_account_info(),
        )
        .commit_and_undelegate(&[
            ctx.accounts.book.to_account_info(),
            ctx.accounts.tape.to_account_info(),
        ])
        .build_and_invoke()?;
        Ok(())
    }
}

/// Credit a finished order to its owner's Trader and zero the slot.
fn settle_slot(book: &mut Book, trader: &mut Trader, slot: u8) -> Result<()> {
    let lot_size = book.lot_size;
    let o = book.orders.get_mut(slot as usize).ok_or(AuctionError::InvalidParams)?;
    require_keys_eq!(o.owner, trader.owner, AuctionError::NotOrderOwner);
    require!(o.status == ORDER_DONE, AuctionError::OrderStillOpen);
    let seq = o.seq;

    let filled_base = o.filled_lots.checked_mul(lot_size).ok_or(AuctionError::Overflow)?;
    if o.side == SIDE_BID {
        let refund = o.locked.checked_sub(o.settled_quote).ok_or(AuctionError::Overflow)?;
        trader.free_base = trader.free_base.checked_add(filled_base).ok_or(AuctionError::Overflow)?;
        trader.free_quote = trader.free_quote.checked_add(refund).ok_or(AuctionError::Overflow)?;
    } else {
        let refund = o.locked.checked_sub(filled_base).ok_or(AuctionError::Overflow)?;
        trader.free_quote = trader.free_quote.checked_add(o.settled_quote).ok_or(AuctionError::Overflow)?;
        trader.free_base = trader.free_base.checked_add(refund).ok_or(AuctionError::Overflow)?;
    }
    *o = Order::default();
    book.used_slots -= 1;
    trader.open_orders -= 1;
    if let Some(r) = trader.receipts.iter_mut().find(|r| r.used && r.slot == slot && r.seq == seq) {
        *r = Receipt::default();
    }
    Ok(())
}

/// The instruction the crank runs. Hydra rejects signer metas, and the crank PDA
/// must not be listed: the instructions sysvar authenticates it.
fn scheduled_clear_batch(book: &Pubkey, tape: &Pubkey) -> ([SchedMeta; 3], Vec<u8>) {
    (
        [
            SchedMeta::writable(book.to_bytes()),
            SchedMeta::writable(tape.to_bytes()),
            SchedMeta::readonly(Instructions::id().to_bytes()),
        ],
        anchor_lang::InstructionData::data(&crate::instruction::ClearBatch {}),
    )
}

// ───────────────────────────── Events ─────────────────────────────

#[event]
pub struct OrderAccepted {
    pub slot: u8,
}

#[event]
pub struct BatchCleared {
    pub batch_no: u64,
    pub price_ticks: u64,
    pub volume_lots: u64,
}

// ───────────────────────────── Base-layer contexts ─────────────────────────────

#[derive(Accounts)]
pub struct InitMarket<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    pub base_mint: Box<Account<'info, Mint>>,
    pub quote_mint: Box<Account<'info, Mint>>,
    #[account(
        init,
        payer = authority,
        space = 8 + Market::INIT_SPACE,
        seeds = [MARKET_SEED, base_mint.key().as_ref(), quote_mint.key().as_ref(), authority.key().as_ref()],
        bump
    )]
    pub market: Box<Account<'info, Market>>,
    #[account(init, payer = authority, space = Book::SPACE, seeds = [BOOK_SEED, market.key().as_ref()], bump)]
    pub book: AccountLoader<'info, Book>,
    #[account(init, payer = authority, space = 8 + Tape::INIT_SPACE, seeds = [TAPE_SEED, market.key().as_ref()], bump)]
    pub tape: Box<Account<'info, Tape>>,
    #[account(
        init,
        payer = authority,
        associated_token::mint = base_mint,
        associated_token::authority = market
    )]
    pub base_vault: Box<Account<'info, TokenAccount>>,
    #[account(
        init,
        payer = authority,
        associated_token::mint = quote_mint,
        associated_token::authority = market
    )]
    pub quote_vault: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct OpenTrader<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    pub market: Box<Account<'info, Market>>,
    #[account(
        init,
        payer = owner,
        space = 8 + Trader::INIT_SPACE,
        seeds = [TRADER_SEED, market.key().as_ref(), owner.key().as_ref()],
        bump
    )]
    pub trader: Account<'info, Trader>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Deposit<'info> {
    pub owner: Signer<'info>,
    #[account(has_one = base_vault, has_one = quote_vault)]
    pub market: Box<Account<'info, Market>>,
    #[account(
        mut,
        seeds = [TRADER_SEED, market.key().as_ref(), owner.key().as_ref()],
        bump = trader.bump,
        has_one = owner,
        has_one = market
    )]
    pub trader: Account<'info, Trader>,
    #[account(mut, token::mint = market.base_mint, token::authority = owner)]
    pub owner_base: Box<Account<'info, TokenAccount>>,
    #[account(mut, token::mint = market.quote_mint, token::authority = owner)]
    pub owner_quote: Box<Account<'info, TokenAccount>>,
    #[account(mut)]
    pub base_vault: Box<Account<'info, TokenAccount>>,
    #[account(mut)]
    pub quote_vault: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct Withdraw<'info> {
    pub owner: Signer<'info>,
    #[account(has_one = base_vault, has_one = quote_vault)]
    pub market: Box<Account<'info, Market>>,
    #[account(
        mut,
        seeds = [TRADER_SEED, market.key().as_ref(), owner.key().as_ref()],
        bump = trader.bump,
        has_one = owner,
        has_one = market
    )]
    pub trader: Account<'info, Trader>,
    #[account(mut, token::mint = market.base_mint)]
    pub owner_base: Box<Account<'info, TokenAccount>>,
    #[account(mut, token::mint = market.quote_mint)]
    pub owner_quote: Box<Account<'info, TokenAccount>>,
    #[account(mut)]
    pub base_vault: Box<Account<'info, TokenAccount>>,
    #[account(mut)]
    pub quote_vault: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct ReopenBook<'info> {
    pub authority: Signer<'info>,
    #[account(mut, has_one = authority)]
    pub book: AccountLoader<'info, Book>,
}

#[delegate]
#[derive(Accounts)]
pub struct DelegateBook<'info> {
    pub authority: Signer<'info>,
    #[account(has_one = authority)]
    pub market: Box<Account<'info, Market>>,
    /// CHECK: The Book PDA to delegate.
    #[account(mut, del, seeds = [BOOK_SEED, market.key().as_ref()], bump)]
    pub book: UncheckedAccount<'info>,
    /// CHECK: Optional target validator (the TEE validator), forwarded in DelegateConfig.
    pub validator: Option<UncheckedAccount<'info>>,
}

#[delegate]
#[derive(Accounts)]
pub struct DelegateTape<'info> {
    pub authority: Signer<'info>,
    #[account(has_one = authority)]
    pub market: Box<Account<'info, Market>>,
    /// CHECK: The Tape PDA to delegate.
    #[account(mut, del, seeds = [TAPE_SEED, market.key().as_ref()], bump)]
    pub tape: UncheckedAccount<'info>,
    /// CHECK: Optional target validator, forwarded in DelegateConfig.
    pub validator: Option<UncheckedAccount<'info>>,
}

#[delegate]
#[derive(Accounts)]
pub struct DelegateTrader<'info> {
    pub owner: Signer<'info>,
    pub market: Box<Account<'info, Market>>,
    /// CHECK: The Trader PDA to delegate.
    #[account(mut, del, seeds = [TRADER_SEED, market.key().as_ref(), owner.key().as_ref()], bump)]
    pub trader: UncheckedAccount<'info>,
    /// CHECK: Optional target validator, forwarded in DelegateConfig.
    pub validator: Option<UncheckedAccount<'info>>,
}

// ───────────────────────────── ER contexts ─────────────────────────────

#[derive(Accounts)]
pub struct StartSession<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(mut, has_one = authority, has_one = tape)]
    pub book: AccountLoader<'info, Book>,
    /// CHECK: only its key is scheduled; checked by `has_one = tape`.
    pub tape: UncheckedAccount<'info>,
    /// CHECK: Permission PDA `[PERMISSION_SEED, book]` under the Permission Program.
    #[account(mut, seeds = [PERMISSION_SEED, book.key().as_ref()], bump, seeds::program = PERMISSION_PROGRAM_ID)]
    pub book_permission: UncheckedAccount<'info>,
    /// CHECK: Hydra crank PDA `[b"crank", book, seed]`, checked in the handler.
    #[account(mut)]
    pub crank: UncheckedAccount<'info>,
    /// CHECK: Ephemeral rent vault.
    #[account(mut, address = MAGIC_ACCOUNT_VAULT_ID)]
    pub vault: UncheckedAccount<'info>,
    /// CHECK: Magic program.
    #[account(address = MAGIC_PROGRAM_ID)]
    pub magic_program: UncheckedAccount<'info>,
    /// CHECK: Permission program.
    #[account(address = PERMISSION_PROGRAM_ID)]
    pub permission_program: UncheckedAccount<'info>,
    /// CHECK: Hydra ephemeral program, invoked via CPI.
    #[account(address = hydra_api::ephemeral::ID)]
    pub hydra_program: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct TraderPermission<'info> {
    pub owner: Signer<'info>,
    #[account(
        mut,
        seeds = [TRADER_SEED, trader.market.as_ref(), owner.key().as_ref()],
        bump = trader.bump,
        has_one = owner
    )]
    pub trader: Account<'info, Trader>,
    /// CHECK: Permission PDA `[PERMISSION_SEED, trader]`.
    #[account(mut, seeds = [PERMISSION_SEED, trader.key().as_ref()], bump, seeds::program = PERMISSION_PROGRAM_ID)]
    pub permission: UncheckedAccount<'info>,
    /// CHECK: Ephemeral rent vault.
    #[account(mut, address = MAGIC_ACCOUNT_VAULT_ID)]
    pub vault: UncheckedAccount<'info>,
    /// CHECK: Magic program.
    #[account(address = MAGIC_PROGRAM_ID)]
    pub magic_program: UncheckedAccount<'info>,
    /// CHECK: Permission program.
    #[account(address = PERMISSION_PROGRAM_ID)]
    pub permission_program: UncheckedAccount<'info>,
}

/// Signed by the trader's wallet, or by a session key whose `SessionTokenV2`
/// was created by that wallet for this program (checked by `session_auth_or`).
#[derive(Accounts, Session)]
pub struct PlaceOrder<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,
    #[account(
        mut,
        seeds = [TRADER_SEED, trader.market.as_ref(), trader.owner.as_ref()],
        bump = trader.bump,
        constraint = trader.market == book.load()?.market @ AuctionError::WrongMarket
    )]
    pub trader: Account<'info, Trader>,
    #[account(mut)]
    pub book: AccountLoader<'info, Book>,
    #[session(signer = signer, authority = trader.owner.key())]
    pub session_token: Option<Account<'info, SessionTokenV2>>,
}

#[derive(Accounts, Session)]
pub struct OwnOrder<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,
    #[account(
        mut,
        seeds = [TRADER_SEED, trader.market.as_ref(), trader.owner.as_ref()],
        bump = trader.bump,
        constraint = trader.market == book.load()?.market @ AuctionError::WrongMarket
    )]
    pub trader: Account<'info, Trader>,
    #[account(mut)]
    pub book: AccountLoader<'info, Book>,
    #[session(signer = signer, authority = trader.owner.key())]
    pub session_token: Option<Account<'info, SessionTokenV2>>,
}

#[derive(Accounts)]
pub struct ForceClaim<'info> {
    pub authority: Signer<'info>,
    #[account(mut, has_one = authority)]
    pub book: AccountLoader<'info, Book>,
    #[account(
        mut,
        seeds = [TRADER_SEED, trader.market.as_ref(), trader.owner.as_ref()],
        bump = trader.bump,
        constraint = trader.market == book.load()?.market @ AuctionError::WrongMarket
    )]
    pub trader: Account<'info, Trader>,
}

#[derive(Accounts)]
pub struct ClearBatch<'info> {
    #[account(mut, has_one = tape)]
    pub book: AccountLoader<'info, Book>,
    #[account(mut, seeds = [TAPE_SEED, tape.market.as_ref()], bump = tape.bump)]
    pub tape: Box<Account<'info, Tape>>,
    /// CHECK: Instructions sysvar, read to verify the Hydra crank caller.
    #[account(address = Instructions::id())]
    pub instructions_sysvar: UncheckedAccount<'info>,
}

#[commit]
#[derive(Accounts)]
pub struct CheckpointTape<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut, seeds = [TAPE_SEED, tape.market.as_ref()], bump = tape.bump)]
    pub tape: Box<Account<'info, Tape>>,
}

#[commit]
#[derive(Accounts)]
pub struct CloseTraderSession<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(
        mut,
        seeds = [TRADER_SEED, trader.market.as_ref(), owner.key().as_ref()],
        bump = trader.bump,
        has_one = owner
    )]
    pub trader: Account<'info, Trader>,
    /// CHECK: Permission PDA `[PERMISSION_SEED, trader]`.
    #[account(mut, seeds = [PERMISSION_SEED, trader.key().as_ref()], bump, seeds::program = PERMISSION_PROGRAM_ID)]
    pub permission: UncheckedAccount<'info>,
    /// CHECK: Ephemeral rent vault.
    #[account(mut, address = MAGIC_ACCOUNT_VAULT_ID)]
    pub vault: UncheckedAccount<'info>,
    /// CHECK: Permission program.
    #[account(address = PERMISSION_PROGRAM_ID)]
    pub permission_program: UncheckedAccount<'info>,
}

#[commit]
#[derive(Accounts)]
pub struct EndSession<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(mut, has_one = authority, has_one = tape)]
    pub book: AccountLoader<'info, Book>,
    #[account(mut, seeds = [TAPE_SEED, tape.market.as_ref()], bump = tape.bump)]
    pub tape: Box<Account<'info, Tape>>,
    /// CHECK: Permission PDA `[PERMISSION_SEED, book]`.
    #[account(mut, seeds = [PERMISSION_SEED, book.key().as_ref()], bump, seeds::program = PERMISSION_PROGRAM_ID)]
    pub book_permission: UncheckedAccount<'info>,
    /// CHECK: Ephemeral rent vault.
    #[account(mut, address = MAGIC_ACCOUNT_VAULT_ID)]
    pub vault: UncheckedAccount<'info>,
    /// CHECK: Permission program.
    #[account(address = PERMISSION_PROGRAM_ID)]
    pub permission_program: UncheckedAccount<'info>,
}
