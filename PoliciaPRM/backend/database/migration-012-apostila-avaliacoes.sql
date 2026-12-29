-- SYSTEM ATLAS | MIGRACAO 012 (Apostila e Avaliações)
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

COMMIT;
