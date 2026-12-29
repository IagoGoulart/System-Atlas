import { z } from 'zod'; import multer from 'multer'; import { q } from '../config/database.js'; import { AppError, wrap, idParam } from '../utils/http.js'; import { audit } from '../utils/log.js'; import { rankParams, checkRank } from '../utils/rank-access.js'
// PDFs ficam no PostgreSQL (sem URL pública): só saem pela API, depois da conferência de patente.
export const MAX_PDF_BYTES = 4 * 1024 * 1024 // o proxy da Vercel aceita no máximo ~4,5 MB
const multipart = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_PDF_BYTES, files: 1, fields: 8, parts: 9, fieldSize: 200 * 1024 } }).single('file')
export const pdf = (req, res, next) => multipart(req, res, e => !e ? next() : next(new AppError(e.code === 'LIMIT_FILE_SIZE' ? 413 : 400, e.code === 'LIMIT_FILE_SIZE' ? 'PDF muito grande (máximo 4 MB).' : 'Envio inválido.')))
const body = z.object({ title: z.string().trim().min(3, 'Informe um título com pelo menos 3 letras.').max(120), description: z.string().trim().max(500).default(''), category: z.enum(['Apostila', 'Teórico', 'Complementar', 'Instrução']), content: z.string().trim().max(50000).default(''), minRankId: z.coerce.number().int().positive('Escolha a patente mínima.'), removeFile: z.enum(['true', 'false']).default('false') })
const readFile = f => { if (!f) return null
  if (f.buffer.subarray(0, 5).toString('latin1') !== '%PDF-') throw new AppError(400, 'O arquivo precisa ser um PDF.')
  const name = Buffer.from(f.originalname, 'latin1').toString('utf8').replace(/[\\/\x00-\x1f"]/g, '_').slice(-120)
  return { name, data: f.buffer, size: f.buffer.length } }
const COLS = `m.id,m.title,m.description,m.category,m.min_rank_id "minRankId",r.name "minRank",r.sort_order "rankOrder",m.file_name "fileName",m.file_size "fileSize",m.updated_at "updatedAt",u.nick author`
const FROM = 'from study_materials m join ranks r on r.id=m.min_rank_id left join users u on u.id=m.author_id'
const VISIBLE = '($1::boolean or r.sort_order <= $2::int)'
// Documento acima da patente responde 404, como se não existisse.
const find = async (req, cols) => { const [m] = await q(`select ${cols} ${FROM} where ${VISIBLE} and m.id=$3`, [...rankParams(req.user, 'apostila'), idParam(req)]); if (!m) throw new AppError(404, 'Documento não encontrado.'); return m }
export const list = wrap(async (req, res) => res.json(await q(`select ${COLS} ${FROM} where ${VISIBLE} order by r.sort_order,m.title`, rankParams(req.user, 'apostila'))))
export const get = wrap(async (req, res) => res.json(await find(req, `${COLS},m.content`)))
export const file = wrap(async (req, res) => { const m = await find(req, 'm.file_name,m.file_data'); if (!m.file_data) throw new AppError(404, 'Este documento não tem arquivo.')
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(m.file_name)}`, 'X-Content-Type-Options': 'nosniff' }); res.send(m.file_data) })
export const create = wrap(async (req, res) => { const b = body.parse(req.body); const f = readFile(req.file)
  if (!f && !b.content) throw new AppError(400, 'Anexe um PDF ou escreva o conteúdo.')
  await checkRank(req.user, 'apostila', b.minRankId)
  const [x] = await q('insert into study_materials(title,description,category,content,min_rank_id,file_name,file_data,file_size,author_id) values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id', [b.title, b.description, b.category, b.content, b.minRankId, f?.name ?? null, f?.data ?? null, f?.size ?? null, req.user.id])
  await audit(null, { req, type: 'Apostila', action: 'Cadastrou documento', target: b.title }); res.status(201).json(x) })
export const update = wrap(async (req, res) => { const b = body.parse(req.body); const f = readFile(req.file); const old = await find(req, 'm.id,m.title,(m.file_data is not null) has_file')
  const drop = b.removeFile === 'true' && !f
  if (!f && !b.content && (drop || !old.has_file)) throw new AppError(400, 'Anexe um PDF ou escreva o conteúdo.')
  await checkRank(req.user, 'apostila', b.minRankId)
  await q(`update study_materials set title=$1,description=$2,category=$3,content=$4,min_rank_id=$5,
    file_name=case when $6::boolean then $7 else file_name end,file_data=case when $6::boolean then $8 else file_data end,file_size=case when $6::boolean then $9::int else file_size end,updated_at=now() where id=$10`,
    [b.title, b.description, b.category, b.content, b.minRankId, Boolean(f) || drop, f?.name ?? null, f?.data ?? null, f?.size ?? null, old.id])
  await audit(null, { req, type: 'Apostila', action: 'Editou documento', target: b.title }); res.json({ ok: true }) })
export const remove = wrap(async (req, res) => { const m = await find(req, 'm.id,m.title'); await q('delete from study_materials where id=$1', [m.id]); await audit(null, { req, type: 'Apostila', action: 'Excluiu documento', target: m.title }); res.json({ ok: true }) })
