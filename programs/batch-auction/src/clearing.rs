//! Uniform-price call auction. Pure functions so they can be unit-tested
//! without a validator.

use crate::state::{Order, MAX_ORDERS, ORDER_DONE, ORDER_OPEN, SIDE_ASK, SIDE_BID};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Clearing {
    pub price_ticks: u64,
    pub volume_lots: u64,
}

/// Pick the price that maximises executed volume. Ties: smallest imbalance,
/// then closest to the last clearing price, then the lower price.
pub fn find_clearing_price(orders: &[Order; MAX_ORDERS], last_price: u64) -> Clearing {
    let mut best = Clearing::default();
    let mut best_imbalance = u64::MAX;
    let mut best_distance = u64::MAX;

    for candidate in orders.iter().filter(|o| o.status == ORDER_OPEN) {
        let p = candidate.price_ticks;
        let mut demand: u64 = 0;
        let mut supply: u64 = 0;
        for o in orders.iter().filter(|o| o.status == ORDER_OPEN) {
            if o.side == SIDE_BID && o.price_ticks >= p {
                demand = demand.saturating_add(o.remaining());
            } else if o.side == SIDE_ASK && o.price_ticks <= p {
                supply = supply.saturating_add(o.remaining());
            }
        }
        let volume = demand.min(supply);
        if volume == 0 {
            continue;
        }
        let imbalance = demand.abs_diff(supply);
        let distance = if last_price == 0 { 0 } else { p.abs_diff(last_price) };
        let better = volume > best.volume_lots
            || (volume == best.volume_lots && imbalance < best_imbalance)
            || (volume == best.volume_lots
                && imbalance == best_imbalance
                && distance < best_distance)
            || (volume == best.volume_lots
                && imbalance == best_imbalance
                && distance == best_distance
                && p < best.price_ticks);
        if better {
            best = Clearing { price_ticks: p, volume_lots: volume };
            best_imbalance = imbalance;
            best_distance = distance;
        }
    }
    best
}

/// Fill `volume` lots on one side in price priority (bids high→low, asks
/// low→high). The marginal price level is filled pro rata; rounding remainders
/// go one lot at a time to the earliest orders at that level.
/// Returns the lots filled per slot.
pub fn allocate_side(
    orders: &[Order; MAX_ORDERS],
    side: u8,
    clearing_price: u64,
    volume: u64,
) -> [u64; MAX_ORDERS] {
    let mut fills = [0u64; MAX_ORDERS];
    let mut done = [false; MAX_ORDERS];
    let mut left = volume;

    let eligible = |o: &Order| {
        o.status == ORDER_OPEN
            && o.side == side
            && if side == SIDE_BID {
                o.price_ticks >= clearing_price
            } else {
                o.price_ticks <= clearing_price
            }
    };

    while left > 0 {
        // Best remaining price level on this side.
        let mut level: Option<u64> = None;
        for (i, o) in orders.iter().enumerate() {
            if done[i] || !eligible(o) {
                continue;
            }
            level = Some(match level {
                None => o.price_ticks,
                Some(l) if side == SIDE_BID => l.max(o.price_ticks),
                Some(l) => l.min(o.price_ticks),
            });
        }
        let Some(level) = level else { break };

        let mut level_total: u64 = 0;
        for (i, o) in orders.iter().enumerate() {
            if !done[i] && eligible(o) && o.price_ticks == level {
                level_total = level_total.saturating_add(o.remaining());
            }
        }

        if level_total <= left {
            for (i, o) in orders.iter().enumerate() {
                if !done[i] && eligible(o) && o.price_ticks == level {
                    fills[i] = o.remaining();
                    done[i] = true;
                }
            }
            left -= level_total;
            continue;
        }

        // Pro rata at the marginal level.
        let mut given: u64 = 0;
        for (i, o) in orders.iter().enumerate() {
            if !done[i] && eligible(o) && o.price_ticks == level {
                let share = (o.remaining() as u128 * left as u128 / level_total as u128) as u64;
                fills[i] = share;
                given += share;
            }
        }
        let mut remainder = left - given;
        while remainder > 0 {
            // Earliest order at this level that still has room.
            let mut pick: Option<usize> = None;
            for (i, o) in orders.iter().enumerate() {
                if !done[i]
                    && eligible(o)
                    && o.price_ticks == level
                    && fills[i] < o.remaining()
                    && pick.map_or(true, |p| o.seq < orders[p].seq)
                {
                    pick = Some(i);
                }
            }
            match pick {
                Some(i) => {
                    fills[i] += 1;
                    remainder -= 1;
                }
                None => break,
            }
        }
        for (i, o) in orders.iter().enumerate() {
            if eligible(o) && o.price_ticks == level {
                done[i] = true;
            }
        }
        left = 0;
    }
    fills
}

/// Run one batch in place. Returns the clearing (volume 0 = no cross).
pub fn run_batch(orders: &mut [Order; MAX_ORDERS], last_price: u64, tick_size: u64) -> Option<Clearing> {
    let clearing = find_clearing_price(orders, last_price);
    if clearing.volume_lots == 0 {
        return Some(clearing);
    }
    let bid_fills = allocate_side(orders, SIDE_BID, clearing.price_ticks, clearing.volume_lots);
    let ask_fills = allocate_side(orders, SIDE_ASK, clearing.price_ticks, clearing.volume_lots);

    for i in 0..MAX_ORDERS {
        let f = bid_fills[i] + ask_fills[i];
        if f == 0 {
            continue;
        }
        let o = &mut orders[i];
        let quote = f.checked_mul(clearing.price_ticks)?.checked_mul(tick_size)?;
        o.filled_lots = o.filled_lots.checked_add(f)?;
        o.settled_quote = o.settled_quote.checked_add(quote)?;
        if o.remaining() == 0 {
            o.status = ORDER_DONE;
        }
    }
    Some(clearing)
}

#[cfg(test)]
mod tests {
    use super::*;
    use anchor_lang::prelude::Pubkey;

    fn order(side: u8, price: u64, qty: u64, seq: u64) -> Order {
        Order {
            owner: Pubkey::new_unique(),
            side,
            status: ORDER_OPEN,
            price_ticks: price,
            qty_lots: qty,
            seq,
            ..Order::default()
        }
    }

    fn book(list: &[Order]) -> [Order; MAX_ORDERS] {
        let mut b = [Order::default(); MAX_ORDERS];
        for (i, o) in list.iter().enumerate() {
            b[i] = *o;
        }
        b
    }

    #[test]
    fn no_cross_no_trade() {
        let mut b = book(&[order(SIDE_BID, 99, 10, 0), order(SIDE_ASK, 101, 10, 1)]);
        let c = run_batch(&mut b, 100, 1).unwrap();
        assert_eq!(c.volume_lots, 0);
        assert_eq!(b[0].filled_lots, 0);
    }

    #[test]
    fn uniform_price_and_conservation() {
        let mut b = book(&[
            order(SIDE_BID, 105, 10, 0),
            order(SIDE_BID, 102, 10, 1),
            order(SIDE_ASK, 100, 8, 2),
            order(SIDE_ASK, 103, 20, 3),
        ]);
        let c = run_batch(&mut b, 0, 1).unwrap();
        // At 102: demand 20, supply 8 -> 8. At 103: demand 10, supply 28 -> 10. At 105: 10.
        assert_eq!(c.volume_lots, 10);
        let bought: u64 = b.iter().filter(|o| o.side == SIDE_BID).map(|o| o.filled_lots).sum();
        let sold: u64 = b.iter().filter(|o| o.side == SIDE_ASK && o.status != 0).map(|o| o.filled_lots).sum();
        assert_eq!(bought, sold);
        let paid: u64 = b.iter().filter(|o| o.side == SIDE_BID).map(|o| o.settled_quote).sum();
        let got: u64 = b.iter().filter(|o| o.side == SIDE_ASK).map(|o| o.settled_quote).sum();
        assert_eq!(paid, got);
        // Every fill happens at one price, never worse than a limit.
        for o in b.iter().filter(|o| o.filled_lots > 0) {
            assert_eq!(o.settled_quote, o.filled_lots * c.price_ticks);
        }
    }

    #[test]
    fn pro_rata_at_margin() {
        let mut b = book(&[
            order(SIDE_BID, 100, 3, 0),
            order(SIDE_BID, 100, 3, 1),
            order(SIDE_ASK, 100, 5, 2),
        ]);
        let c = run_batch(&mut b, 0, 1).unwrap();
        assert_eq!(c.volume_lots, 5);
        assert_eq!(b[0].filled_lots + b[1].filled_lots, 5);
        assert_eq!(b[0].filled_lots, 3); // earliest gets the remainder lot
        assert_eq!(b[1].filled_lots, 2);
        assert_eq!(b[2].status, ORDER_DONE);
    }
}
