-- SYSTEM ATLAS | PostgreSQL 14 ou superior | Rode UMA vez em um banco vazio.
create extension if not exists citext;

create table rank_categories (
  id int generated always as identity primary key, name text not null unique,
  sort_order int not null default 100, created_at timestamptz not null default now());
insert into rank_categories(name,sort_order) values ('Praças',1),('Oficiais',2),('Alto Comando',3);

create table ranks (
  id int generated always as identity primary key,
  name text not null unique, abbr text not null,
  category text not null constraint ranks_category_fk references rank_categories(name) on update cascade,
  sort_order int not null, is_default boolean not null default false,
  constraint ranks_order_uq unique (sort_order) deferrable initially deferred);
create unique index ranks_one_default on ranks(is_default) where is_default;

create table divisions (
  id int generated always as identity primary key,
  slug text not null unique, name text not null unique,
  description text not null default '', image_url text, created_at timestamptz not null default now());
create table division_roles (
  id int generated always as identity primary key,
  name text not null, division_id int references divisions(id) on delete cascade,
  kind text not null default 'custom' check (kind in ('lider','vice','membro','custom')),
  sort_order int not null default 100);
create unique index division_roles_fixed on division_roles(kind) where kind <> 'custom';
create unique index division_roles_name_uq on division_roles (coalesce(division_id,0), lower(name));
-- Permissões de cada cargo DENTRO de cada divisão (valem só enquanto o militar estiver na divisão)
create table division_role_perms (
  division_id int not null references divisions(id) on delete cascade, division_role_id int not null references division_roles(id) on delete cascade,
  permission_key text not null, primary key (division_id, division_role_id, permission_key));

create table users (
  id int generated always as identity primary key,
  nick citext not null unique check (nick ~ '^[A-Za-z0-9._=?!@:,-]{1,30}$'),
  habbo_unique_id text not null unique,
  password_hash text, real_name text, -- sem senha = perfil pendente de contratado que ainda não se cadastrou
  status text not null default 'pendente' check (status in ('pendente','ativo','suspenso','desligado','bloqueado','recusado')),
  status_reason text, status_changed_at timestamptz, status_changed_by int references users(id),
  rank_id int references ranks(id), joined_at date,
  approved_at timestamptz, approved_by int references users(id), habbo_verified_at timestamptz,
  token_version int not null default 0, failed_attempts int not null default 0, locked_until timestamptz,
  last_login_at timestamptz, last_login_ip inet,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index users_status_idx on users(status);
create index users_rank_idx on users(rank_id);

create table profile_banners (
  id int generated always as identity primary key,
  name text not null check (length(trim(name)) between 2 and 40),
  image_url text not null unique,
  sort_order int not null default 0,
  created_by int references users(id) on delete set null,
  created_at timestamptz not null default now());
alter table users add column profile_banner_id int references profile_banners(id) on delete set null;
create index users_profile_banner_idx on users(profile_banner_id);

create table user_divisions (
  user_id int not null references users(id) on delete cascade,
  division_id int not null references divisions(id),
  division_role_id int not null references division_roles(id),
  primary key (user_id, division_id));
create table user_nick_history (
  id int generated always as identity primary key, user_id int not null references users(id),
  old_nick citext not null, new_nick citext not null, changed_by int references users(id), changed_at timestamptz not null default now());

create table roles (id int generated always as identity primary key, name text not null unique, is_super boolean not null default false, created_at timestamptz not null default now());
create table permissions (key text primary key, label text not null);
create table role_permissions (role_id int not null references roles(id) on delete cascade, permission_key text not null references permissions(key) on delete cascade, primary key (role_id, permission_key));
create table user_roles (user_id int not null references users(id) on delete cascade, role_id int not null references roles(id) on delete cascade, primary key (user_id, role_id));

create table verification_codes (
  id int generated always as identity primary key, user_id int not null references users(id) on delete cascade,
  purpose text not null check (purpose in ('cadastro','recuperacao')), code text not null,
  expires_at timestamptz not null, used_at timestamptz, attempts int not null default 0, created_at timestamptz not null default now());
create index verification_codes_lookup on verification_codes(user_id, purpose);

create table blacklist (
  id int generated always as identity primary key, nick citext not null unique, habbo_unique_id text,
  reason text not null, active boolean not null default true, created_by int references users(id), created_at timestamptz not null default now());

create table operations (
  id int generated always as identity primary key,
  kind text not null check (kind in ('promocoes','rebaixamentos','advertencias','contratos','demissoes','lista-negra','vendas-cargos')),
  target_user_id int references users(id), target_nick citext not null, target_habbo_id text, target_rank_label text,
  detail text not null, comment text not null, extra jsonb not null default '{}',
  from_rank_id int references ranks(id), to_rank_id int references ranks(id),
  annulled_at timestamptz, annulled_by int references users(id), annul_reason text,
  created_by int not null references users(id), created_at timestamptz not null default now());
create index operations_kind_idx on operations(kind, created_at desc);
create index operations_target_idx on operations(target_user_id);

create table requests (
  id int generated always as identity primary key, type text not null check (type in ('aval','nick')),
  user_id int not null references users(id), payload jsonb not null,
  status text not null default 'pendente' check (status in ('pendente','aprovado','recusado')),
  decided_by int references users(id), decided_at timestamptz, created_at timestamptz not null default now());
create index requests_status_idx on requests(status);

create table publications (
  id int generated always as identity primary key, title text not null, summary text not null, body text not null, image_url text,
  important boolean not null default false, author_id int not null references users(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index publications_date_idx on publications(created_at desc);
create table documents (
  id int generated always as identity primary key, title text not null,
  category text not null check (category in ('Institucional','Conduta','Orientações')), body text not null, image_url text,
  author_id int not null references users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table lessons (
  id int generated always as identity primary key, name text not null unique, description text not null default '', created_at timestamptz not null default now());
-- Quem ministra cada aula são divisões
create table lesson_divisions (lesson_id int not null references lessons(id) on delete cascade, division_id int not null references divisions(id) on delete cascade, primary key (lesson_id, division_id));
create table lesson_records (
  id int generated always as identity primary key, lesson_id int not null references lessons(id), taught_by int not null references users(id),
  taught_at timestamptz not null, notes text not null default '', annulled_at timestamptz, annulled_by int references users(id), annul_reason text, created_at timestamptz not null default now());
create index lesson_records_date_idx on lesson_records(taught_at desc);
create table lesson_attendees (id int generated always as identity primary key, record_id int not null references lesson_records(id) on delete cascade, user_id int references users(id), nick citext not null);
create index lesson_attendees_nick_idx on lesson_attendees(nick);
create index lesson_attendees_user_idx on lesson_attendees(user_id);
create table scripts (
  id int generated always as identity primary key, title text not null, min_rank_id int references ranks(id), lesson_id int references lessons(id), body text not null, image_url text,
  author_id int not null references users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now());

create table notifications (
  id int generated always as identity primary key, user_id int not null references users(id) on delete cascade,
  text text not null, link text, created_at timestamptz not null default now(), read_at timestamptz);
create index notifications_user_idx on notifications(user_id, created_at desc);

create table access_logs (
  id int generated always as identity primary key, user_id int references users(id) on delete set null, nick citext,
  ip inet, user_agent text, success boolean not null, is_vpn boolean, created_at timestamptz not null default now());
create index access_logs_ip_idx on access_logs(ip, created_at desc);
create index access_logs_user_idx on access_logs(user_id, created_at desc);
create index access_logs_created_at_idx on access_logs(created_at);
create index users_last_login_ip_retention_idx on users(last_login_at) where last_login_ip is not null;

create table audit_log (
  id int generated always as identity primary key, actor_id int references users(id) on delete set null, actor_nick citext,
  type text not null, action text not null, target text, before jsonb, after jsonb, ip inet, created_at timestamptz not null default now());
create index audit_log_idx on audit_log(created_at desc);
create function audit_no_update() returns trigger language plpgsql as $$ begin raise exception 'O log de auditoria não pode ser alterado.'; end $$;
create trigger audit_no_update before update on audit_log for each row execute function audit_no_update();

create table finance_expenses (
  id bigint generated always as identity primary key,
  occurred_on date not null default current_date,
  category text not null check (category in ('pagamentos','eventos','premiacoes','mobis','outros')),
  buyer_nick text,
  cash_cents bigint not null default 0 check (cash_cents>=0),
  coins integer not null default 0 check (coins>=0),
  note text not null default '',
  created_by int references users(id) on delete set null,
  created_at timestamptz not null default now(),
  legacy_entry_id bigint unique,
  cancelled_at timestamptz,
  cancelled_by int references users(id) on delete set null,
  cancel_reason text,
  constraint finance_expenses_cancellation_check check (
    (cancelled_at is null and cancelled_by is null and cancel_reason is null)
    or (cancelled_at is not null and cancel_reason is not null and length(trim(cancel_reason))>=3)
  ),
  constraint finance_expenses_amount_check check (cash_cents>0 or coins>0)
);
create index finance_expenses_occurred_on_idx on finance_expenses(occurred_on desc, id desc);
create index finance_expenses_category_occurred_on_idx on finance_expenses(category, occurred_on desc, id desc);
create index finance_expenses_buyer_date_idx on finance_expenses(lower(buyer_nick), occurred_on desc, id desc) where buyer_nick is not null;

create table finance_budgets (
  category text primary key check (category in ('pagamentos','eventos','premiacoes','mobis','outros')),
  cash_limit_cents bigint not null default 0 check (cash_limit_cents>=0),
  coin_limit integer not null default 0 check (coin_limit>=0),
  updated_by int references users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint finance_budgets_limit_check check (cash_limit_cents>0 or coin_limit>0)
);

create table settings (key text primary key, value jsonb not null);

-- ===== Dados iniciais =====
insert into ranks(name,abbr,category,sort_order,is_default) values
 ('Soldado','SD','Praças',1,true),('Cabo','CB','Praças',2,false),('Sargento','SGT','Praças',3,false),('Tenente','TEN','Oficiais',4,false),
 ('Capitão','CAP','Oficiais',5,false),('Major','MAJ','Oficiais',6,false),('Tenente-coronel','TC','Alto Comando',7,false),('Coronel','CEL','Alto Comando',8,false);
insert into divisions(slug,name) values ('rh','Recursos Humanos'),('marketing','Marketing'),('corregedoria','Corregedoria'),('instrutores','Instrutores'),('professores','Professores');
insert into division_roles(name,kind,sort_order) values ('Líder','lider',1),('Vice-líder','vice',2),('Integrante','membro',3);
insert into permissions(key,label) values
 ('portal.view','Acessar o portal'),('operations.view','Ver listagens de operações'),('hr.operations','Promover, rebaixar, advertir, contratar e registrar vendas'),
 ('hr.dismiss','Demitir e usar a lista negra'),('documents.manage','Criar e editar documentos'),('scripts.view','Ver scripts'),('scripts.manage','Criar, editar e excluir scripts'),('lessons.register','Registrar aulas'),('admin.lessons','Dashboard: aulas'),('division.members','Gerenciar os membros da própria divisão'),('publications.manage','Criar e editar publicações'),
 ('divisions.manage','Gerenciar divisões'),('admin.dashboard','Dashboard: visão geral'),('admin.requests','Dashboard: solicitações'),('admin.security','Dashboard: segurança'),
 ('admin.members','Dashboard: membros'),('admin.ranks','Dashboard: hierarquia e patentes'),('admin.roles','Dashboard: cargos e permissões'),('admin.audit','Dashboard: log de auditoria'),('admin.settings','Dashboard: configurações'),('admin.finance','Dashboard: financeiro');
insert into roles(name,is_super) values ('Administração Máxima',true),('Recursos Humanos',false),('Corregedoria',false),('Marketing',false);
insert into role_permissions select r.id,p from roles r, unnest(array['portal.view','operations.view','hr.operations','admin.dashboard','admin.requests','documents.manage']) p where r.name='Recursos Humanos';
insert into role_permissions select r.id,p from roles r, unnest(array['portal.view','operations.view','hr.operations','admin.dashboard','admin.security','admin.audit']) p where r.name='Corregedoria';
insert into role_permissions select r.id,p from roles r, unnest(array['portal.view','publications.manage','documents.manage']) p where r.name='Marketing';
-- Cargos dentro das divisões: Líder e Vice-líder gerenciam os membros; Instrutores e Professores registram aulas e cuidam dos scripts.
insert into division_role_perms select d.id,r.id,'division.members' from divisions d cross join division_roles r where r.kind in ('lider','vice');
insert into division_role_perms select d.id,r.id,p from divisions d cross join division_roles r cross join unnest(array['scripts.view','scripts.manage','lessons.register']) p where d.slug in ('instrutores','professores') and r.kind in ('lider','vice','membro');
insert into settings(key,value) values ('general','{"system_name":"SYSTEM ATLAS","institutional_text":"Organização e hierarquia a serviço da corporação.","primary_color":"#1E463A","secondary_color":"#2F6F5E","logo_url":null,"login_bg_url":null}');

-- ===== Cloudinary (equivale a migration-010-cloudinary.sql; ja incluido para bancos novos) =====
-- Guarda o public_id do Cloudinary ao lado de cada image_url e registra tudo o que o sistema enviou.
-- Nada e apagado: as imagens antigas (/uploads/...) continuam funcionando ate serem migradas com `npm run media:migrate`.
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

-- ===== Apostila e Avaliações (equivale a migration-012; já incluído para bancos novos) =====
-- SYSTEM ATLAS | MIGRACAO 012 (Apostila e Avaliações)
-- Pode ser executada mais de uma vez. Nada é apagado.

-- Cargo "de base": as permissões dele valem para TODOS os militares ativos.
ALTER TABLE roles ADD COLUMN IF NOT EXISTS is_base boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS roles_one_base ON roles(is_base) WHERE is_base;

INSERT INTO permissions(key,label) VALUES
 ('apostila.view','Apostila: acessar a página'),
 ('apostila.create','Apostila: cadastrar documentos'),
 ('apostila.edit','Apostila: editar documentos'),
 ('apostila.delete','Apostila: excluir documentos'),
 ('apostila.manage','Apostila: gerenciar tudo (todas as patentes)'),
 ('avaliacoes.view','Avaliações: acessar a página'),
 ('avaliacoes.create','Avaliações: criar'),
 ('avaliacoes.edit','Avaliações: editar, publicar e encerrar'),
 ('avaliacoes.delete','Avaliações: excluir'),
 ('avaliacoes.manage','Avaliações: gerenciar tudo e ver resultados')
ON CONFLICT (key) DO NOTHING;

-- O cargo de base só recebe as permissões iniciais quando é criado (rodar de novo não desfaz suas escolhas).
WITH novo AS (
  INSERT INTO roles(name,is_base)
  SELECT 'Todos os militares', true WHERE NOT EXISTS (SELECT 1 FROM roles WHERE is_base)
  RETURNING id)
INSERT INTO role_permissions(role_id,permission_key)
SELECT novo.id, k FROM novo CROSS JOIN unnest(ARRAY['apostila.view','avaliacoes.view']) k;

CREATE TABLE IF NOT EXISTS study_materials (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL CHECK (category IN ('Apostila','Teórico','Complementar','Instrução')),
  content text NOT NULL DEFAULT '',
  min_rank_id int NOT NULL REFERENCES ranks(id),
  file_name text,
  file_data bytea,
  file_size int,
  author_id int REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (file_data IS NOT NULL OR content <> ''));

CREATE TABLE IF NOT EXISTS exams (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  min_rank_id int NOT NULL REFERENCES ranks(id),
  status text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','publicada','encerrada')),
  max_attempts int NOT NULL DEFAULT 1 CHECK (max_attempts BETWEEN 1 AND 10),
  pass_percent int NOT NULL DEFAULT 70 CHECK (pass_percent BETWEEN 0 AND 100),
  author_id int REFERENCES users(id) ON DELETE SET NULL,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE IF NOT EXISTS exam_questions (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  exam_id int NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  position int NOT NULL,
  prompt text NOT NULL,
  options jsonb NOT NULL,
  correct int NOT NULL CHECK (correct >= 0));
CREATE INDEX IF NOT EXISTS exam_questions_exam_idx ON exam_questions(exam_id, position);

-- answers guarda uma cópia da prova respondida: o histórico não muda se a avaliação for editada.
CREATE TABLE IF NOT EXISTS exam_attempts (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  exam_id int NOT NULL REFERENCES exams(id),
  user_id int NOT NULL REFERENCES users(id),
  answers jsonb NOT NULL,
  score int NOT NULL,
  total int NOT NULL,
  passed boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS exam_attempts_user_idx ON exam_attempts(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS exam_attempts_exam_idx ON exam_attempts(exam_id, user_id);

