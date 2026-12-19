-- SYSTEM ATLAS | MIGRACAO 011 (perfil de militar pendente na contratacao)
-- Pode ser executada mais de uma vez. Nada e apagado.
-- 1) Perfil pendente nao tem conta ainda: sem senha ate a pessoa se cadastrar.
-- 2) Corrige contratacoes antigas feitas para quem nao tinha conta (ficavam so em "operations",
--    sem perfil): cria o perfil pendente e liga o contrato a ele.

BEGIN;

ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;

-- Alguns bancos tem a restricao users_account_chk (senha obrigatoria, exceto status sem_conta/bloqueado).
-- Se ela existir, passa a aceitar tambem 'pendente' sem senha (perfil de contratado que ainda nao se cadastrou).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'users'::regclass AND conname = 'users_account_chk') THEN
    ALTER TABLE users DROP CONSTRAINT users_account_chk;
    ALTER TABLE users ADD CONSTRAINT users_account_chk
      CHECK (password_hash IS NOT NULL OR status IN ('pendente', 'sem_conta', 'bloqueado'));
  END IF;
END $$;

-- Perfis 'sem_conta' que ja tem contrato ativo viram perfis pendentes (aparecem em Militares como Pendente).
UPDATE users u SET status = 'pendente', updated_at = now()
WHERE u.status = 'sem_conta'
  AND EXISTS (SELECT 1 FROM operations o WHERE o.target_user_id = u.id AND o.kind = 'contratos' AND o.annulled_at IS NULL);

WITH c AS (
  SELECT DISTINCT ON (o.target_habbo_id)
         o.target_habbo_id, o.target_nick,
         COALESCE(o.to_rank_id, (SELECT rk.id FROM ranks rk WHERE rk.name = o.extra->>'Patente inicial')) AS rank_id
  FROM operations o
  WHERE o.kind = 'contratos' AND o.annulled_at IS NULL AND o.target_user_id IS NULL AND o.target_habbo_id IS NOT NULL
  ORDER BY o.target_habbo_id, o.created_at DESC)
INSERT INTO users (nick, habbo_unique_id, password_hash, status, rank_id)
SELECT c.target_nick, c.target_habbo_id, NULL, 'pendente', c.rank_id
FROM c
WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.habbo_unique_id = c.target_habbo_id OR u.nick = c.target_nick);

UPDATE operations o SET target_user_id = u.id
FROM users u
WHERE o.kind = 'contratos' AND o.annulled_at IS NULL AND o.target_user_id IS NULL
  AND o.target_habbo_id = u.habbo_unique_id AND u.status = 'pendente';

COMMIT;
