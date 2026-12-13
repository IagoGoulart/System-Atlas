-- SYSTEM ATLAS | MIGRACAO 008. Pode ser executada mais de uma vez.
begin;

alter table finance_expenses add column if not exists buyer_nick text;
alter table finance_expenses add column if not exists cancelled_at timestamptz;
alter table finance_expenses add column if not exists cancelled_by int references users(id) on delete set null;
alter table finance_expenses add column if not exists cancel_reason text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname='finance_expenses_cancellation_check' and conrelid='finance_expenses'::regclass
  ) then
    alter table finance_expenses add constraint finance_expenses_cancellation_check check (
      (cancelled_at is null and cancelled_by is null and cancel_reason is null)
      or (cancelled_at is not null and cancel_reason is not null and length(trim(cancel_reason))>=3)
    );
  end if;
end
$$;

create index if not exists finance_expenses_buyer_date_idx
  on finance_expenses(lower(buyer_nick), occurred_on desc, id desc)
  where buyer_nick is not null;

create table if not exists finance_budgets (
  category text primary key check (category in ('pagamentos','eventos','premiacoes','mobis','outros')),
  cash_limit_cents bigint not null default 0 check (cash_limit_cents>=0),
  coin_limit integer not null default 0 check (coin_limit>=0),
  updated_by int references users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint finance_budgets_limit_check check (cash_limit_cents>0 or coin_limit>0)
);

commit;
