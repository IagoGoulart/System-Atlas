-- SYSTEM ATLAS | MIGRACAO 006. Pode ser executada mais de uma vez.
begin;

create table if not exists finance_entries (
  id bigint generated always as identity primary key,
  type text not null check (type in ('purchase','payout','opening_balance','adjustment')),
  occurred_on date not null default current_date,
  coin_delta integer not null default 0,
  cash_cents bigint not null default 0,
  hours integer,
  member_id int references users(id) on delete set null,
  member_nick citext,
  note text not null default '',
  created_by int references users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint finance_entries_shape_check check (
    (type='purchase' and coin_delta>0 and cash_cents>0 and hours is null and member_id is null and member_nick is null)
    or (type='payout' and coin_delta<0 and cash_cents=0 and hours>0 and coin_delta=-hours and member_nick is not null)
    or (type='opening_balance' and coin_delta>0 and cash_cents=0 and hours is null and member_id is null and member_nick is null)
    or (type='adjustment' and (coin_delta<>0 or cash_cents<>0) and hours is null and member_id is null and member_nick is null and length(trim(note))>=3)
  )
);

create index if not exists finance_entries_occurred_on_idx on finance_entries(occurred_on desc, id desc);
create index if not exists finance_entries_type_occurred_on_idx on finance_entries(type, occurred_on desc, id desc);
create unique index if not exists finance_entries_single_opening_balance_idx on finance_entries(type) where type='opening_balance';

insert into permissions(key,label) values ('admin.finance','Dashboard: financeiro')
on conflict (key) do update set label=excluded.label;

commit;
