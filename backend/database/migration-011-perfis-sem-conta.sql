-- SYSTEM ATLAS | MIGRACAO 011 (perfis sem conta). Pode ser executada mais de uma vez.
-- Quem recebe promocao, advertencia ou lista negra sem ter conta ganha um PERFIL (status 'sem_conta') ligado ao ID do Habbo.
-- Quando a pessoa se cadastra, a conta e vinculada a esse mesmo perfil e todo o historico e mantido.
begin;

alter table users alter column password_hash drop not null;
alter table users add column if not exists auto_created_at timestamptz; -- preenchido quando o perfil nasceu automaticamente (sem conta)

alter table users drop constraint if exists users_status_check;
alter table users add constraint users_status_check check (status in ('pendente','ativo','suspenso','desligado','bloqueado','recusado','sem_conta'));
-- Rede de seguranca: so 'sem_conta' e 'bloqueado' (lista negra) podem existir sem senha. Ninguem entra sem senha.
alter table users drop constraint if exists users_account_chk;
alter table users add constraint users_account_chk check (password_hash is not null or status in ('sem_conta','bloqueado'));

-- Aula que exige conta: o registro de presenca recusa alunos que ainda nao se cadastraram.
alter table lessons add column if not exists requires_account boolean not null default false;

commit;
