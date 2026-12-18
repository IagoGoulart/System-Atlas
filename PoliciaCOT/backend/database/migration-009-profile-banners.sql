-- SYSTEM ATLAS | MIGRACAO 009. Pode ser executada mais de uma vez.
begin;

create table if not exists profile_banners (
  id int generated always as identity primary key,
  name text not null check (length(trim(name)) between 2 and 40),
  image_url text not null unique,
  sort_order int not null default 0,
  created_by int references users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table users
  add column if not exists profile_banner_id int references profile_banners(id) on delete set null;

create index if not exists users_profile_banner_idx on users(profile_banner_id);

commit;
