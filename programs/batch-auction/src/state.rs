use anchor_lang::prelude::*;

/// Order slots per book. Keeps the delegated Book well under the 10,240-byte
/// commit limit (validators refuse to commit larger accounts).
pub const MAX_ORDERS: usize = 48;
/// Clearing prints kept on the public tape (ring buffer).
pub const TAPE_LEN: usize = 32;
/// Plain commits of the tape allowed per delegation. The validator hard-stops a
/// plain commit once the commit nonce reaches 10 (error 0xA0000000) unless a
/// delegated fee payer + magic_fee_vault is wired; leave room for safety.
pub const MAX_TAPE_CHECKPOINTS: u8 = 8;

pub const SIDE_BID: u8 = 0;
pub const SIDE_ASK: u8 = 1;

pub const ORDER_EMPTY: u8 = 0;
pub const ORDER_OPEN: u8 = 1;
/// Filled, expired or cancelled: waiting for the owner to claim.
pub const ORDER_DONE: u8 = 2;

pub const SESSION_IDLE: u8 = 0;
pub const SESSION_LIVE: u8 = 1;
pub const SESSION_CLOSED: u8 = 2;

/// Public market config. Lives on Solana and is never delegated.
#[account]
#[derive(InitSpace)]
pub struct Market {
    pub authority: Pubkey,
    /// SPL mint of the tokenized stock (base asset).
    pub base_mint: Pubkey,
    /// SPL mint of the quote stablecoin (e.g. USDC).
    pub quote_mint: Pubkey,
    /// Market-PDA-owned ATAs. Custody stays on Solana, never delegated.
    pub base_vault: Pubkey,
    pub quote_vault: Pubkey,
    pub book: Pubkey,
    pub tape: Pubkey,
    /// Base atoms per lot.
    pub lot_size: u64,
    /// Quote atoms per lot per price tick.
    pub tick_size: u64,
    pub bump: u8,
}

/// Zero-copy: Borsh-deserializing 48 orders onto the 4 KB SBF stack overflows it.
#[zero_copy]
#[derive(Default)]
pub struct Order {
    pub owner: Pubkey,
    pub price_ticks: u64,
    pub qty_lots: u64,
    pub filled_lots: u64,
    /// Bid: quote atoms locked at the limit. Ask: base atoms locked.
    pub locked: u64,
    /// Bid: quote atoms paid at clearing prices. Ask: quote atoms received.
    pub settled_quote: u64,
    /// Last batch number this order may trade in.
    pub expires_after_batch: u64,
    /// Arrival sequence: tie-break for rounding remainders.
    pub seq: u64,
    pub side: u8,
    pub status: u8,
    pub _pad: [u8; 6],
}

impl Order {
    pub fn remaining(&self) -> u64 {
        self.qty_lots.saturating_sub(self.filled_lots)
    }
}

/// The sealed order book. Delegated to the TEE validator (Private ER) with an
/// ephemeral permission that has no members: no wallet, including the market
/// operator, can read it. Only program logic inside the TEE sees the orders.
/// It must be empty (every slot claimed and zeroed) before it may be undelegated,
/// so no order ever reaches Solana in plaintext.
#[account(zero_copy)]
pub struct Book {
    pub market: Pubkey,
    pub authority: Pubkey,
    pub tape: Pubkey,
    /// Hydra crank allowed to call `clear_batch`.
    pub crank: Pubkey,
    pub lot_size: u64,
    pub tick_size: u64,
    pub interval_slots: u64,
    pub session_batches: u64,
    /// Number of batches cleared in the current session.
    pub batch_no: u64,
    pub next_seq: u64,
    pub open_orders: u16,
    pub used_slots: u16,
    pub status: u8,
    pub bump: u8,
    pub _pad: [u8; 2],
    pub orders: [Order; MAX_ORDERS],
}

impl Book {
    pub const SPACE: usize = 8 + core::mem::size_of::<Book>();
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Default, InitSpace)]
pub struct Print {
    pub batch_no: u64,
    pub price_ticks: u64,
    pub volume_lots: u64,
    pub slot: u64,
}

/// Public outcome of each batch: clearing price and volume only. Delegated to the
/// same TEE validator with no permission, so anyone can read it on the ER;
/// checkpoints and the final commit put it on Solana.
#[account]
#[derive(InitSpace)]
pub struct Tape {
    pub market: Pubkey,
    pub batch_no: u64,
    pub last_price_ticks: u64,
    pub head: u8,
    pub checkpoints: u8,
    pub bump: u8,
    pub prints: [Print; TAPE_LEN],
}

/// Open (unclaimed) orders a single trader may hold at once.
pub const MAX_TRADER_ORDERS: usize = 8;

/// The trader's own copy of one of their orders. The sealed Book is unreadable
/// even to its traders, so the owner calls `sync_receipts` (gasless, on the ER)
/// to copy their own fills here, where only they can read them.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Default, InitSpace)]
pub struct Receipt {
    pub used: bool,
    pub slot: u8,
    pub side: u8,
    /// ORDER_OPEN or ORDER_DONE as last synced from the book.
    pub status: u8,
    pub seq: u64,
    pub price_ticks: u64,
    pub qty_lots: u64,
    pub filled_lots: u64,
    pub settled_quote: u64,
}

/// A trader's balances inside one market. Deposits and withdrawals happen on
/// Solana while it is undelegated; while delegated to the Private ER it is
/// readable only by its owner.
#[account]
#[derive(InitSpace)]
pub struct Trader {
    pub market: Pubkey,
    pub owner: Pubkey,
    pub free_base: u64,
    pub free_quote: u64,
    /// Order slots in the book that belong to this trader and are not yet claimed.
    pub open_orders: u16,
    /// Set once the owner-only ephemeral permission exists on the ER.
    pub private: bool,
    pub bump: u8,
    pub receipts: [Receipt; MAX_TRADER_ORDERS],
}
