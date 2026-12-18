-- SYSTEM ATLAS | MIGRAÇÃO 005. Rode uma vez em bancos existentes; pode repetir sem risco.
-- Índices para remover logs de login e IPs antigos sem afetar o histórico de auditoria.
create index if not exists access_logs_created_at_idx on access_logs(created_at);
create index if not exists users_last_login_ip_retention_idx on users(last_login_at) where last_login_ip is not null;
