-- SYSTEM ATLAS | MIGRACAO 013 (Scripts passa a se chamar Avaliação; remove a página "Avaliações")
-- Rode depois da 012. Pode ser executada mais de uma vez.
-- Os conteúdos de Scripts não são alterados. Tabelas de provas já criadas (exams*) ficam guardadas, sem uso.
BEGIN;
UPDATE permissions SET label='Ver avaliação' WHERE key='scripts.view';
UPDATE permissions SET label='Criar, editar e excluir avaliações' WHERE key='scripts.manage';
DELETE FROM division_role_perms WHERE permission_key LIKE 'avaliacoes.%';
DELETE FROM permissions WHERE key LIKE 'avaliacoes.%'; -- apaga também das permissões dos cargos (cascade)
COMMIT;
