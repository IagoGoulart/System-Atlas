-- Perfis criados automaticamente + "Lista Negra" passa a se chamar "Exonerados".
-- Rode UMA vez no banco que já existe. Pode rodar de novo sem estragar nada. Nada é apagado.
BEGIN;

-- Bancos com a restrição users_account_chk (senha obrigatória) passam a aceitar também 'desligado' sem senha
-- (demissão de quem ainda não tinha cadastro).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'users'::regclass AND conname = 'users_account_chk') THEN
    ALTER TABLE users DROP CONSTRAINT users_account_chk;
    ALTER TABLE users ADD CONSTRAINT users_account_chk
      CHECK (password_hash IS NOT NULL OR status IN ('pendente', 'sem_conta', 'bloqueado', 'desligado'));
  END IF;
END $$;

UPDATE operations SET detail = 'Exoneração' WHERE kind = 'lista-negra' AND detail = 'Inclusão na lista negra';
UPDATE permissions SET label = 'Demitir e exonerar' WHERE key = 'hr.dismiss';

COMMIT;
