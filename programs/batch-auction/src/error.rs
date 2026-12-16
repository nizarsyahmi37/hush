use anchor_lang::prelude::*;

#[error_code]
pub enum AuctionError {
    #[msg("Invalid parameters")]
    InvalidParams,
    #[msg("Arithmetic overflow")]
    Overflow,
    #[msg("Insufficient free balance")]
    InsufficientFunds,
    #[msg("Book has no free order slot")]
    BookFull,
    #[msg("Session is not in the required state")]
    WrongSessionState,
    #[msg("Trader account is not private yet: call init_trader_permission")]
    TraderNotPrivate,
    #[msg("Order belongs to another trader")]
    NotOrderOwner,
    #[msg("Order is not open")]
    OrderNotOpen,
    #[msg("Order is still open")]
    OrderStillOpen,
    #[msg("Unclaimed orders remain")]
    OrdersOutstanding,
    #[msg("Crank account does not match the expected Hydra PDA")]
    WrongCrank,
    #[msg("Trader belongs to another market")]
    WrongMarket,
    #[msg("Tape checkpoint limit reached for this delegation")]
    CheckpointLimit,
    #[msg("Trader already has the maximum number of unclaimed orders")]
    TooManyOrders,
}
