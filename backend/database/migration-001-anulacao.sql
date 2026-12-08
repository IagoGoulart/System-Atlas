-- Rode UMA vez no banco que você JÁ criou (quem criar o banco do zero com o init.sql novo não precisa).
alter table operations
  add column if not exists from_rank_id int references ranks(id),
  add column if not exists to_rank_id int references ranks(id),
  add column if not exists annulled_at timestamptz,
  add column if not exists annulled_by int references users(id),
  add column if not exists annul_reason text;
