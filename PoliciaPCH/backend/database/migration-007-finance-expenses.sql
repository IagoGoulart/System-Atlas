-- SYSTEM ATLAS | MIGRACAO 007. Pode ser executada mais de uma vez.
begin;

create table if not exists finance_expenses (
  id bigint generated always as identity primary key,
  occurred_on date not null default current_date,
  category text not null check (category in ('pagamentos','eventos','premiacoes','mobis','outros')),
  cash_cents bigint not null default 0 check (cash_cents>=0),
  coins integer not null default 0 check (coins>=0),
  note text not null default '',
  created_by int references users(id) on delete set null,
  created_at timestamptz not null default now(),
  legacy_entry_id bigint unique,
  constraint finance_expenses_amount_check check (cash_cents>0 or coins>0)
);

create index if not exists finance_expenses_occurred_on_idx on finance_expenses(occurred_on desc, id desc);
create index if not exists finance_expenses_category_occurred_on_idx on finance_expenses(category, occurred_on desc, id desc);

do $$
begin
  if to_regclass('public.finance_entries') is not null then
    insert into finance_expenses(category,occurred_on,cash_cents,coins,note,created_by,legacy_entry_id)
    select 'outros',occurred_on,cash_cents,coin_delta,note,created_by,id
    from finance_entries
    where type='purchase' and (cash_cents>0 or coin_delta>0)
    on conflict (legacy_entry_id) do nothing;
  end if;
end
$$;

insert into permissions(key,label) values ('admin.finance','Dashboard: financeiro')
on conflict (key) do update set label=excluded.label;

commit;
