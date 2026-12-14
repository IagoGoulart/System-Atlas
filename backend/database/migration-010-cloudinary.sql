-- SYSTEM ATLAS | MIGRACAO 010 (Cloudinary). Pode ser executada mais de uma vez.
-- Guarda o public_id do Cloudinary ao lado de cada image_url e registra tudo o que o sistema enviou.
-- Nada e apagado: as imagens antigas (/uploads/...) continuam funcionando ate serem migradas com `npm run media:migrate`.
begin;

create table if not exists media_files (
  id int generated always as identity primary key,
  public_id text not null unique,
  url text not null unique,
  format text,
  bytes int,
  width int,
  height int,
  uploaded_by int references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists media_files_created_idx on media_files(created_at);

-- Apagar no Cloudinary falhou? O public_id fica aqui e o servidor tenta de novo mais tarde (o registro do banco nunca fica preso).
create table if not exists media_cleanup_queue (
  public_id text primary key,
  attempts int not null default 0,
  last_error text,
  next_attempt_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists media_cleanup_next_idx on media_cleanup_queue(next_attempt_at);

alter table publications add column if not exists image_public_id text;
alter table documents add column if not exists image_public_id text;
alter table scripts add column if not exists image_public_id text;
alter table divisions add column if not exists image_public_id text;
alter table profile_banners add column if not exists image_public_id text;
-- Logotipo, fundo do login e favicon ficam em settings (JSON): logo_public_id, login_bg_public_id e favicon_public_id.

commit;
