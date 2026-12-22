# Hush

**Paper trading with hidden orders.** A practice stock-trading game where every order stays secret until it is matched, once a second, at one fair price.

## Sealed call auctions for tokenized stocks

Off-hours trading for tokenized stocks (xStocks, Ondo and similar SPL tokens) in short **call auctions**. Orders are **sealed inside a MagicBlock Private Ephemeral Rollup** (a TEE-backed validator). A **Hydra crank** clears a batch every ~1 s at **one uniform price**. Only that price and volume are public. Custody stays in SPL vaults on Solana.

```
Solana (base layer)                          Private ER (devnet-tee, TEE)
───────────────────                          ────────────────────────────
Market config  (never delegated)
Base/quote SPL vaults (never delegated)
Trader ── deposit ──► delegate ────────────► Trader  (permission: owner only)
Book   ─────────────► delegate ────────────► Book    (permission: no members, sealed)
Tape   ─────────────► delegate ────────────► Tape    (no permission, public)
                                             Hydra crank ── every N slots ──► clear_batch
Trader ◄── commit+undelegate ◄───────────── close_trader_session
withdraw
Book+Tape ◄── commit+undelegate ◄────────── end_session (book must be all zeroes)
```

## Live demo

**https://hush-magicblock.vercel.app** (devnet, test tokens only)

1. Connect a devnet wallet and press **Get test funds**: 10 test shares, $2,500 test USDC, and enough devnet SOL for the fees.
2. Press **Join the private rollup**. This means up to three prompts: TEE sign-in, one Solana transaction (open account, deposit, delegate, session key), and one rollup permission. After that, trading has no popups.
3. Buy or sell. A labelled market-maker bot quotes about 0.2% each side of the real stock price, so most marketable orders fill in the next one-second batch.

The keeper and maker for every market is `36CTmvXFRrp7CKRTS3fTEsbtfD7ebsgWXctGpRQWyxva`, a devnet-only throwaway key that is also the test mints' authority.

A 56-second motion graphic is in [docs/promo.mp4](docs/promo.mp4); it plays live at `/promo`.

### Running the demo yourself

```bash
cd app
cp .env.example .env.local
npm run demo:setup     # keeper key, test mints, first market, maker inventory -> app/.demo/ (git-ignored)
npm run demo:bot       # keeper + maker loop; keep it running (or use the cron route below)
npm run demo:status    # public tape + the maker's own receipts
APP_URL=http://localhost:3000 npm run demo:visitor   # smoke test: faucet -> join -> buy from the maker -> claim
```

`demo:setup` prints the `NEXT_PUBLIC_DEMO_*` values for the first market. The faucet and keeper also need `KEEPER_SECRET_KEY`, the contents of `app/.demo/keeper.json`, as a server-only env var. Every variable is listed in [app/.env.example](app/.env.example).

**Always-on without a server: the keeper runs as a cron-triggered API route.** `GET /api/keeper` does one stateless keeper + maker pass (4 to 8 s); everything it needs is read from chain. An external scheduler such as cron-job.org calls it every minute with `Authorization: Bearer $CRON_SECRET`. Maker orders live 90 batches, so quotes outlast the gap between calls, and sessions roll over within about two minutes. `npm run demo:bot` runs the same tick in a local loop instead; don't run both.

Server-only env vars for the keeper: `KEEPER_SECRET_KEY`, `CRON_SECRET`. Optional: `ACTIVITY_SECRET_KEY`, `PYTH_API_KEY`, `DEMO_REF_TICKS` (25000), `DEMO_INTERVAL_SLOTS` (100), `DEMO_SESSION_BATCHES` (3600), `DEMO_MAKER_TTL` (90), `DEMO_MAKER_SPREAD` (0.002).

`npm run demo:peek` shows what a stranger signed in to the TEE can read: the Tape, but not the Book or anyone's Trader account.

What each keeper pass does:
- **Keeper.** When a session's last batch clears, it force-claims every trader's leftover orders into their own accounts (traders are found from public deposit transactions). Then it commits and undelegates the scrubbed book, tops up the Book's rent, re-delegates it and starts the next session. The gap between sessions is about 15 s.
- **Maker.** It keeps one bid and one ask resting. Its orders are sealed like everyone else's, and it cannot see other orders.

### Practice markets

Four practice markets run on devnet, all quoted by the same keeper and all using one test-USDC mint, so a starter pack's dollars work in every market. Each is a **test token whose price follows a real US stock**. The tokens are not the real shares and are not backed by anything.

| Symbol | Follows | Market |
|---|---|---|
| TSLA | Tesla | `GJqK9fugM7oHdmGQxnrRJKDCtgocgbpAGvMjxMobQ5rt` |
| NVDA | NVIDIA | `8oUWMFb8BCwAmMTczqFCSpr3ggvR2g7w9z1F1ikrBBRV` |
| AAPL | Apple | `DoVKFjMgTx3ApcQJkAWCBR3Nmcg2KfhmScvqo4e1sfHW` |
| F | Ford | `B45Pd5MHYgZGG4HVxVmmVXKBfsj3HFhrG6xs8oSwqjrS` |

**Real prices** come from `app/src/lib/reference.ts`: Pyth (Hermes) when `PYTH_API_KEY` is set, otherwise Yahoo Finance's public chart endpoint (no key, unofficial, may be delayed). On every cron tick the maker quotes about 0.2% either side of the real price. When the US market is closed, the last price is used and the markets keep trading around it. `GET /api/reference` serves the same prices to the app.

The list lives in `app/src/lib/markets.ts`. `/api/keeper` ticks every market in parallel on each cron call, and `/api/faucet` takes `{wallet, market}`. To add one: `SYMBOL=XYZ REF_TICKS=5000 npm run demo:add-market` (about 0.035 SOL from the keeper), then add the printed addresses to `markets.ts`.

Each cron tick the maker re-quotes around the real price with a little noise, and a second, labelled **activity bot** (`5BT7nw3nsw76Sg6i2G3QFp2JR2wE4wu65HHeX2pY2s2C`, created by `npm run demo:activity`, key in `ACTIVITY_SECRET_KEY`) places one small order that crosses the maker. That gives every market about one real match a minute even with no visitors, so the charts move. Both bots trade test tokens only.

## Layout

| Path | What |
|---|---|
| `programs/batch-auction/src/lib.rs` | Anchor program: delegation, ER permissions, Hydra crank, commit/undelegate, SPL vaults |
| `programs/batch-auction/src/clearing.rs` | Uniform-price call auction (pure functions plus unit tests) |
| `programs/batch-auction/src/state.rs` | `Market`, zero-copy `Book` (48 order slots), `Tape`, `Trader` |
| `app/src/lib/connections.ts` | Base connection, router `getDelegationStatus`, TEE connection with attestation and auth token |
| `app/src/lib/client.ts` | Typed actions, each marked BASE or ER |
| `app/src/lib/markets.ts` | The four practice markets and their addresses |
| `app/src/lib/keeper.ts` | Stateless keeper, maker and activity-bot pass |
| `app/src/lib/reference.ts` | Real stock prices (Pyth Hermes, Yahoo fallback) |
| `app/src/app/*` | Next.js pages: home, market (chart + trading), operator console, `/promo` motion graphic |
| `app/src/app/api/*` | `keeper` (cron), `faucet`, `reference`, `prints` |
| `app/scripts/devnet-e2e.ts` | One full session on devnet: two traders, one crossing batch, settle, withdraw |
| `supabase/schema.sql` | Public data only: market directory and indexed clearing prints |
| `docs/` | Devnet evidence, `promo.mp4` |

## MagicBlock features used

| Feature | Where | Why |
|---|---|---|
| Account delegation and undelegation | `delegate_book/tape/trader`, `end_session`, `close_trader_session` | Hot state runs on the ER. Custody and final balances settle on Solana. |
| Private ER (TEE) and ER-local `EphemeralPermission` | `start_session`, `init_trader_permission` | The Book has no members, so nobody can read it, not even the operator. Each Trader is readable by its owner only. |
| Hydra crank | `start_session` → `clear_batch` with `require_hydra_crank` | Runs a batch every `interval_slots` with no server. Only this book's crank can call it. |
| `MagicIntentBundleBuilder` commits | `checkpoint_tape`, `end_session`, `close_trader_session` | Commits only outcomes: prints, and final balances. |
| Dual connection | `connections.ts` | Base RPC for init/delegate/withdraw. TEE ER (`?token=`) for everything on delegated accounts. Router for delegation status. |
| SPL tokens | `init_market`, `deposit`, `withdraw` | Real SPL custody in market-PDA vaults. |

Not used, on purpose: **VRF**, because clearing is deterministic. The **Private Payments API** and **Ephemeral SPL Token** are listed under "next" as a way to stop deposits from revealing intent.

## Versions

Taken from the MagicBlock dev skill v0.5.3, read 2026-12-21:

- `ephemeral-rollups-sdk` **0.20.2** (validator 2.x line; every public ER runs core 2.x, and devnet-tee reported `2.1.3` today) with features `anchor`, `access-control`, `crank`; `hydra-api` 0.2
- `anchor-lang` / `anchor-spl` **1.2.2** (required by SDK 0.20.x); Anchor CLI 1.2.2 (`avm install 1.2.2`)
- TS: `@magicblock-labs/ephemeral-rollups-sdk` 0.20.2, `@coral-xyz/anchor` 0.32.1, `@solana/web3.js` 1.99.0, Next.js 16, Tailwind 4, Supabase JS 2

## Build and test

```bash
# program
anchor build                 # SBF + IDL into target/
cargo test --lib             # clearing unit tests
# client
cd app && npm install
npm run idl                  # copy IDL/types into app/src/lib/idl after each anchor build
npm run typecheck && npm run build
```

## Run against devnet and the Private ER

1. **Deploy the program** (needs about 4 devnet SOL for a ~500 KB program):
   ```bash
   solana config set --url devnet
   anchor deploy --provider.cluster devnet
   ```
   The program ID is `9mhtVfX7pJjgzdW7AUyw95kySVxuqfCE8eLvNKoVC1jj` (keypair in `target/deploy/`). If you regenerate it, run `anchor keys sync`, rebuild, and run `npm run idl`.
2. **Run the scripted session** (operator wallet needs about 1 devnet SOL):
   ```bash
   cd app && cp .env.example .env.local && npm run e2e:devnet
   ```
   The script creates two test mints (a stand-in stock and a stand-in USDC) and a market. It delegates the Book and Tape to the TEE validator, which it resolves through `getIdentity` rather than a hard-coded key. It then starts a 40-batch session. Alice bids 3 shares at ≤ 101.00 and Bob offers 2 at ≥ 99.50, so one batch clears 2 lots at a single price. Both claim, settle back to Solana, and withdraw.
3. **Run the web app**:
   ```bash
   cd app && npm run dev   # http://localhost:3000
   ```
   - In `/operator`, create the market, delegate it to the Private ER, and start a session (100 ER slots ≈ 1 s on devnet-tee).
   - On `/market/<address>`: open an account, deposit, move into the private rollup, make it private, submit sealed orders, claim, leave, and withdraw.
4. **Supabase (optional):** run `supabase/schema.sql`, set the three Supabase variables in `.env.local`, and insert a row in `markets`. `POST /api/prints?market=<address>` indexes the public tape.

Endpoints, from `.env.example`:

| Layer | Endpoint |
|---|---|
| Base RPC | `https://rpc.magicblock.app/devnet` |
| Router | `https://devnet-router.magicblock.app/` |
| Private ER | `https://devnet-tee.magicblock.app?token=<token>` |

## Status: what is real and what is a stub

**Verified live on devnet + devnet-tee:** a full session ran end to end. See [docs/EVIDENCE.md](docs/EVIDENCE.md) for signatures, the clearing math, and the break test showing a stranger cannot read the Book or a Trader account. The program is deployed and upgradeable at `9mhtVfX7pJjgzdW7AUyw95kySVxuqfCE8eLvNKoVC1jj`.

**Also verified locally**
- `anchor build` produces SBF with no stack warnings.
- The clearing unit tests pass.
- `next build` passes.

**Session keys (MagicBlock Session Keys, `SessionTokenV2`)**
- One wallet signature creates a session on Solana.
- After that, `place_order`, `cancel_order`, `claim` and `sync_receipts` are signed by the session key on the ER, with no popups.
- Withdrawals and leaving the rollup stay wallet-only.

**Order receipts**
- Each Trader keeps up to 8 owner-only receipts.
- `sync_receipts` copies the trader's own fills out of the sealed book. Traders can't read events because the TEE hides transaction logs.

**Stubs and known limits**
- **48 order slots per book.** This keeps the Book under the 10 KB commit limit.
- **Deposits are public on Solana.**
- **Ending a session needs every slot claimed.** The authority's `force_claim_all` now settles leftovers into each trader's own account.
- **Reference prices come off-chain.** MagicBlock's Pricing Oracle has no equity feeds, so the keeper reads Pyth Hermes (needs an API key) or Yahoo Finance (unofficial, may be delayed) and quotes around that.
- **The faucet rate limit is in memory** (one drip per wallet per 5 minutes per server instance), and its SOL comes from the keeper (about 0.03 SOL per new visitor, including two token-account rents).
- **Missing pieces:** no fee, no reference price band, and `/api/prints` is not scheduled.

## What to build next

1. **Demo polish.** A side-by-side of the same order on a public pool and in a sealed batch. Make the layout mobile-first for Seeker.
2. **MagicSVM tests** (`magicsvm` 0.3.1, as in the engine examples). Cover the full lifecycle, plus negative tests: a direct `clear_batch` without a Trigger, a CPI spoof, a foreign crank, and a wrong or expired session token.
3. **Private funding** through the Ephemeral SPL Token or the Private Payments API, so deposits don't reveal intent.
4. **Reference band** from MagicBlock's Pricing Oracle on the ER, if equity feeds are listed.
5. **Audit and scale:** commit a hash of each batch's order set to the tape, and support several books per market.
6. **Mainnet pilot** with real xStock mints: small size, geofenced, and under a legal review.
