-- SYSTEM ATLAS | MIGRACAO 012 (Apostila)
-- Pode ser executada mais de uma vez. Nada é apagado.
BEGIN;

-- Cargo "de base": as permissões dele valem para TODOS os militares ativos.
ALTER TABLE roles ADD COLUMN IF NOT EXISTS is_base boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS roles_one_base ON roles(is_base) WHERE is_base;

INSERT INTO permissions(key,label) VALUES
 ('apostila.view','Apostila: acessar a página'),
 ('apostila.create','Apostila: cadastrar documentos'),
 ('apostila.edit','Apostila: editar documentos'),
 ('apostila.delete','Apostila: excluir documentos'),
 ('apostila.manage','Apostila: gerenciar tudo (todas as patentes)')
ON CONFLICT (key) DO NOTHING;

-- O cargo de base só recebe as permissões iniciais quando é criado (rodar de novo não desfaz suas escolhas).
WITH novo AS (
  INSERT INTO roles(name,is_base)
  SELECT 'Todos os militares', true WHERE NOT EXISTS (SELECT 1 FROM roles WHERE is_base)
  RETURNING id)
INSERT INTO role_permissions(role_id,permission_key)
SELECT novo.id, k FROM novo CROSS JOIN unnest(ARRAY['apostila.view']) k;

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

COMMIT;
