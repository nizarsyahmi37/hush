-- Public data only. Orders, balances and order slots never leave the Private ER / the user's browser.

create table if not exists markets (
  address      text primary key,          -- Market PDA
  symbol       text not null,              -- e.g. "AAPLx/USDC"
  base_mint    text not null,
  quote_mint   text not null,
  session_note text,                       -- e.g. "Fri 20:00 – Mon 04:00 ET"
  created_at   timestamptz not null default now()
);

create table if not exists prints (
  market      text not null references markets(address) on delete cascade,
  batch_no    bigint not null,
  price_ticks bigint not null,
  volume_lots bigint not null,
  er_slot     bigint not null,
  indexed_at  timestamptz not null default now(),
  primary key (market, batch_no)
);

alter table markets enable row level security;
alter table prints  enable row level security;
create policy "public read markets" on markets for select using (true);
create policy "public read prints"  on prints  for select using (true);
-- Writes go through the service role (/api/prints and the operator).
