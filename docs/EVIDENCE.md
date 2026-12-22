# Evidence: devnet run, 2026-12-21

Evidence type: test transactions from wallets we control, **not real users**. Rerun it with
`cd app && npm run e2e:devnet`. Each run creates fresh mints, a fresh market and fresh traders.

| Item | Value |
|---|---|
| Program (devnet, upgradeable) | [`9mhtVfX7pJjgzdW7AUyw95kySVxuqfCE8eLvNKoVC1jj`](https://explorer.solana.com/address/9mhtVfX7pJjgzdW7AUyw95kySVxuqfCE8eLvNKoVC1jj?cluster=devnet) |
| Private ER | `devnet-tee.magicblock.app`, validator `MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo`, core 2.1.3 |
| Market | `CJ8xEb6rFMBacir5sJjvbQZnvJrxnDxmc6EeT6vwGhaH` |
| Alice's session key | `BRHSZLqR1iPjQkv24RaV35X4ppvBxYLVCv5UhAjdDuaD` (SessionTokenV2, one wallet signature) |

## What happened

1. **Market and session.** The Book and Tape were delegated to the TEE validator. `start_session` sealed the Book with a permission that has no members and created a Hydra crank with a 100-slot interval (about 1 s) and 40 batches.
2. **Traders join.** Both traders deposited on Solana, delegated, and made their accounts owner-only.
3. **Orders.** Alice placed her order through her session key, with no wallet popup. Bob placed his with his wallet.
   - Alice bid 3 lots at ≤ 10100 ticks ($101.00).
   - Bob offered 2 lots at ≥ 9950 ticks ($99.50).
4. **Batch.** The crank cleared **2 lots at 9950**, one uniform price for both sides.
5. **Owner-only receipts after `sync_receipts`:**
   - Alice: filled 2 of 3, paid 199,000,000 quote atoms ($199.00).
   - Bob: filled 2 of 2, received 199,000,000 quote atoms.
6. **Claim.** Each trader claimed their order.
   - Alice ended with 2 shares and $301.00. That is her $500 deposit minus $199.00, after the $104.00 refund of her unfilled share and price improvement.
   - Bob ended with 3 shares and $199.00.
7. **Break test.** A stranger with a valid TEE auth token read **neither** the Book **nor** Alice's Trader account. Both came back hidden.
8. **Settlement.** The traders committed and undelegated, with base signatures:
   - [`D8dt1DZh…sLf`](https://explorer.solana.com/tx/D8dt1DZhtPGJDCHrMraeJrNZbo1UYH1nRYF9pJcQpWMuMwMtcTxivPvQ7CjLabRkZ6WwgU1K7zvgTHPnMFs2sLf?cluster=devnet)
   - [`5VPC8sZv…tZXVh`](https://explorer.solana.com/tx/5VPC8sZveLeZq8VCLTPhcavXfykAjndNWWhp9eV7TRs9UJChH5dhRdkzJNwXN5sLQBJu7BKMaXdpDWcSksNtZXVh?cluster=devnet)
9. **Session end.** After the last batch, `end_session` committed and undelegated the scrubbed Book and the Tape: [`4z5rZxsb…MyQK`](https://explorer.solana.com/tx/4z5rZxsbMZhugXG9mbLDxyYZSeUfQahYorwWgNPckKUHFwpgYLHMhT2nirx3iN6mnKPPuK6HBnVXFkjo6ManQyMK?cluster=devnet).
10. **Withdrawal.** Alice withdrew 2,000,000 stock atoms and 301,000,000 USDC atoms on Solana.

An earlier run (market `7SRsb5tm…`) showed the public crank running 39 batches against the no-member Book. Batch 19 printed 2 @ 9950.

## Findings from running live

- The devnet router answers `account has been delegated to unknown ER node` for devnet-tee accounts. Check TEE placement by reading the account's owner on the base layer and on the TEE instead.
- The TEE does not show transaction logs to non-members, so a client cannot read events. Order slots come from owner-only receipts instead.
- `anchor deploy` upgraded the program but failed to upload the IDL on-chain. The client bundles the IDL, so nothing depends on it.

## Demo market and keeper, 2026-12-21

- **Market** `GJqK9fugM7oHdmGQxnrRJKDCtgocgbpAGvMjxMobQ5rt`, keeper `36CTmvXFRrp7CKRTS3fTEsbtfD7ebsgWXctGpRQWyxva`. Sessions run 3,600 batches of 100 ER slots, about one hour.
- **Visitor smoke test, local server.** A fresh wallet got funds from the faucet, joined in one Solana transaction (`ZSsiYKjk…`), and bid 2 shares at $252.50. The order filled at the uniform price of $250.76; the $3.48 of price improvement stayed with the buyer. Free balance afterwards: 12 shares, $1,998.48.
- **Visitor smoke test, production (Vercel).** A second wallet followed the same path: join `3nLs5Vmb…`, 2 shares filled at $251.15. The maker logged `ask filled 2/4 @ limit 25115`.
- **Session rollover**, on a throwaway market (`2AkJGdZ5…`) with 30-batch sessions. Three sessions ran back to back, each with force-claim, `end_session` (commit+undelegate), reopen, top-up, re-delegate and start, with about 15 s between sessions.

### Finding: the Book runs out of rent after one session

The Book pays its own ephemeral rent on the ER (the book permission and the Hydra crank), and that spend is committed back to Solana. A second `start_session` on the same Book failed with `insufficient funds for rent`. The keeper now refills the Book on Solana before every delegation, back to the balance it held right after `init_market`. Each session costs about 10,336 lamports.
