
-- SYSTEM ATLAS | MIGRACAO 010 (Cloudinary)
-- Pode ser executada mais de uma vez.
-- Guarda o public_id do Cloudinary ao lado de cada image_url
-- e registra os arquivos enviados.
-- Nada e apagado: imagens antigas (/uploads/...) continuam
-- funcionando ate serem migradas com npm run media:migrate.

BEGIN;

-- Registro dos arquivos enviados ao Cloudinary
CREATE TABLE IF NOT EXISTS media_files (
  id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id TEXT NOT NULL UNIQUE,
  url TEXT NOT NULL UNIQUE,
  format TEXT,
  bytes INT,
  width INT,
  height INT,
  uploaded_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS media_files_created_idx
ON media_files(created_at);

-- Fila de exclusão de imagens no Cloudinary.
-- Se uma exclusão falhar, o servidor poderá tentar novamente.
CREATE TABLE IF NOT EXISTS media_cleanup_queue (
  public_id TEXT PRIMARY KEY,
  attempts INT NOT NULL DEFAULT 0,
  last_error TEXT,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS media_cleanup_next_idx
ON media_cleanup_queue(next_attempt_at);

-- Identificadores das imagens armazenadas no Cloudinary
ALTER TABLE publications
ADD COLUMN IF NOT EXISTS image_public_id TEXT;

ALTER TABLE documents
ADD COLUMN IF NOT EXISTS image_public_id TEXT;

ALTER TABLE scripts
ADD COLUMN IF NOT EXISTS image_public_id TEXT;

ALTER TABLE divisions
ADD COLUMN IF NOT EXISTS image_public_id TEXT;

ALTER TABLE profile_banners
ADD COLUMN IF NOT EXISTS image_public_id TEXT;

-- Logotipo, fundo do login e favicon ficam em settings (JSON):
-- logo_public_id, login_bg_public_id e favicon_public_id.

COMMIT;
