// Uso (na pasta backend):   npm run media:migrate            -> só mostra o que seria migrado (nada é alterado)
//                           npm run media:migrate -- --apply -> envia ao Cloudinary e atualiza o banco
// Rode onde estiver a pasta de uploads antiga (UPLOAD_DIR). Nenhum arquivo local é apagado. Seguro para rodar mais de uma vez.
import path from 'node:path'; import { env, cloudinaryConfigured } from '../src/config/env.js'; import { pool, tx } from '../src/config/database.js'
import { cloudinaryDriver } from '../src/services/media.js'; import { mediaUrls } from '../src/utils/media-url.js'; import { migrateLegacyUploads } from '../src/services/legacy-migration.js'
if (!cloudinaryConfigured) { console.error('Configure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY e CLOUDINARY_API_SECRET no .env antes de migrar.'); process.exit(1) }
const apply = process.argv.includes('--apply')
try {
  console.log(apply ? 'MODO APLICAR: enviando ao Cloudinary e atualizando o banco...' : 'MODO SIMULAÇÃO (nada será alterado). Use --apply para migrar de verdade.')
  const r = await migrateLegacyUploads({ db: pool, tx, driver: cloudinaryDriver, urls: mediaUrls, folder: env.CLOUDINARY_FOLDER, dir: path.resolve(env.UPLOAD_DIR), apply, log: console.log })
  console.log(JSON.stringify({ referenciadasNoBanco: r.referenced, previstas: r.planned.length, migradas: r.migrated.length, arquivoAusente: r.missing, formatoInvalido: r.invalid, falhas: r.failed }, null, 2))
  if (r.missing.length) console.warn('Atenção: há imagens referenciadas no banco cujo arquivo não está nesta pasta. Elas continuam apontando para /uploads/... (não foram alteradas).')
  process.exitCode = r.failed.length ? 1 : 0
} finally { await pool.end() }
