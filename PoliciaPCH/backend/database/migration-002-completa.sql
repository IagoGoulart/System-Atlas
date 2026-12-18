-- SYSTEM ATLAS | MIGRAÇÃO COMPLETA para um banco que já existe. Rode UMA vez, tudo de uma vez. Pode rodar de novo sem estragar nada.

-- 1) Anulação de operações (se ainda não rodou a migração 001)
alter table operations add column if not exists from_rank_id int references ranks(id), add column if not exists to_rank_id int references ranks(id),
  add column if not exists annulled_at timestamptz, add column if not exists annulled_by int references users(id), add column if not exists annul_reason text;

-- 2) Imagem de capa em documentos e scripts
alter table documents add column if not exists image_url text;
alter table scripts   add column if not exists image_url text;

-- 3) Permissões novas
insert into permissions(key,label) values ('scripts.view','Ver scripts'),('scripts.manage','Criar, editar e excluir scripts'),('lessons.register','Registrar aulas'),
 ('admin.lessons','Dashboard: aulas'),('division.members','Gerenciar os membros da própria divisão') on conflict (key) do nothing;
update permissions set label='Criar e editar documentos' where key='documents.manage';

-- 4) Aulas
create table if not exists lessons (
  id int generated always as identity primary key, name text not null unique, description text not null default '', min_rank_id int references ranks(id), created_at timestamptz not null default now());
create table if not exists lesson_records (
  id int generated always as identity primary key, lesson_id int not null references lessons(id), taught_by int not null references users(id),
  taught_at timestamptz not null, notes text not null default '', annulled_at timestamptz, annulled_by int references users(id), annul_reason text, created_at timestamptz not null default now());
create index if not exists lesson_records_date_idx on lesson_records(taught_at desc);
create table if not exists lesson_attendees (id int generated always as identity primary key, record_id int not null references lesson_records(id) on delete cascade, user_id int references users(id), nick citext not null);
alter table scripts add column if not exists lesson_id int references lessons(id);
alter table scripts alter column min_rank_id drop not null;

-- 5) Cargos das divisões com permissões próprias por divisão
alter table division_roles add column if not exists division_id int references divisions(id) on delete cascade;
alter table division_roles drop constraint if exists division_roles_name_key;
create unique index if not exists division_roles_name_uq on division_roles (coalesce(division_id,0), lower(name));
create table if not exists division_role_perms (
  division_id int not null references divisions(id) on delete cascade, division_role_id int not null references division_roles(id) on delete cascade,
  permission_key text not null, primary key (division_id, division_role_id, permission_key));
-- Líder e Vice-líder gerenciam os membros da própria divisão
insert into division_role_perms select d.id,r.id,'division.members' from divisions d cross join division_roles r where r.kind in ('lider','vice') on conflict do nothing;
-- Instrutores e Professores: aulas e scripts (ajuste depois em Divisões > Gerenciar)
insert into division_role_perms select d.id,r.id,p from divisions d cross join division_roles r cross join unnest(array['scripts.view','scripts.manage','lessons.register']) p
 where d.slug in ('instrutores','professores') and r.kind in ('lider','vice','membro') on conflict do nothing;
-- Se você já tinha rodado a versão anterior (opção "responsável pelos scripts"), converte e remove a coluna antiga
do $$ begin
  if exists (select 1 from information_schema.columns where table_name='divisions' and column_name='grants_scripts') then
    insert into division_role_perms select d.id,r.id,p from divisions d cross join division_roles r cross join unnest(array['scripts.view','scripts.manage','lessons.register']) p
      where d.grants_scripts and r.kind in ('lider','vice','membro') on conflict do nothing;
    alter table divisions drop column grants_scripts;
  end if;
end $$;

-- 6) Configurações: cores e imagem de fundo. O nome da polícia foi removido (vale o nome do System).
update settings set value = (value - 'police_name') || jsonb_build_object(
  'primary_color', coalesce(value->>'primary_color','#1E463A'), 'secondary_color', coalesce(value->>'secondary_color','#2F6F5E'), 'login_bg_url', value->'login_bg_url')
 where key='general';

-- 7) Limpeza dos textos de exemplo que vieram na instalação
update divisions set description='' where description in (
 'Cuida de promoções, contratos e da gestão do efetivo.','Produz as publicações e a identidade visual da polícia.','Apura condutas e garante o cumprimento das regras.',
 'Forma novos militares e acompanha o treinamento.','Ministra aulas e mantém o material didático.');
