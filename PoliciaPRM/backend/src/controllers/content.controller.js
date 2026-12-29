import { z } from 'zod'; import { q, tx } from '../config/database.js'; import { AppError, wrap, idParam, like, uploadUrl } from '../utils/http.js'; import { clean, cleanFor } from '../utils/sanitize.js'; import { audit } from '../utils/log.js'; import { media } from '../services/media.js'
// Troca/remoção de imagem: o banco muda numa transação; o Cloudinary só é limpo DEPOIS do commit e nunca derruba a requisição (falha vai para a fila).
async function withMedia(table, id, { imageUrl, body }, write) { // `table` é sempre um literal do código (nunca vem do cliente)
  const out = await tx(async c => {
    const { rows: [o] } = await c.query(`select image_public_id,body from ${table} where id=$1 for update`, [id]); if (!o) return null
    const img = await media.resolve(imageUrl ?? null, c); await media.checkInline(body, c); await write(c, img)
    return { old: media.idsOf(o.image_public_id, o.body), now: media.idsOf(img.publicId, body) }
  })
  if (out) await media.releaseRemoved(out.old, out.now); return Boolean(out)
}
async function createWithMedia(b, body, insert) { const { id } = await tx(async c => { const img = await media.resolve(b.imageUrl ?? null, c); await media.checkInline(body, c); return insert(c, img) }); return { id } }
async function removeWithMedia(table, id) { // `table` literal do código
  const [r] = await q(`delete from ${table} where id=$1 returning title,image_public_id,body`, [id]); if (!r) return null
  await media.release(media.idsOf(r.image_public_id, r.body)); return r
}
const title = z.string().trim().min(3).max(120); const body = z.string().max(200000)
// ===== Publicações ("Acontece na Polícia") =====
const pub = z.object({ title, summary: z.string().trim().min(3).max(300), body, imageUrl: uploadUrl.nullable().optional(), important: z.boolean().default(false) })
export const pubList = wrap(async (req, res) => { const s = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(12).default(3) }).parse(req.query)
  const [{ n }] = await q('select count(*)::int n from publications')
  const items = await q('select p.id,p.title,p.summary,p.important,p.image_url image,p.created_at "date",a.nick author from publications p join users a on a.id=p.author_id order by p.created_at desc limit $1 offset $2', [s.pageSize, (s.page - 1) * s.pageSize])
  res.json({ items, total: n, pages: Math.max(1, Math.ceil(n / s.pageSize)) }) })
export const pubGet = wrap(async (req, res) => { const [p] = await q('select p.id,p.title,p.summary,p.body,p.important,p.image_url image,p.created_at "date",a.nick author from publications p join users a on a.id=p.author_id where p.id=$1', [idParam(req)]); if (!p) throw new AppError(404, 'Publicação não encontrada.'); res.json(p) })
export const pubCreate = wrap(async (req, res) => { const b = pub.parse(req.body); const body = clean(b.body); const r = await createWithMedia(b, body, async (c, img) => (await c.query('insert into publications(title,summary,body,image_url,image_public_id,important,author_id) values($1,$2,$3,$4,$5,$6,$7) returning id', [b.title, b.summary, body, img.url, img.publicId, b.important, req.user.id])).rows[0]); await audit(null, { req, type: 'Publicação', action: 'Criou publicação', target: b.title }); res.status(201).json(r) })
export const pubUpdate = wrap(async (req, res) => { const b = pub.parse(req.body); const body = clean(b.body); const ok = await withMedia('publications', idParam(req), { imageUrl: b.imageUrl, body }, (c, img) => c.query('update publications set title=$1,summary=$2,body=$3,image_url=$4,image_public_id=$5,important=$6,updated_at=now() where id=$7', [b.title, b.summary, body, img.url, img.publicId, b.important, idParam(req)])); if (!ok) throw new AppError(404, 'Publicação não encontrada.'); await audit(null, { req, type: 'Publicação', action: 'Editou publicação', target: b.title }); res.json({ ok: true }) })
export const pubRemove = wrap(async (req, res) => { const r = await removeWithMedia('publications', idParam(req)); if (!r) throw new AppError(404, 'Publicação não encontrada.'); await audit(null, { req, type: 'Publicação', action: 'Excluiu publicação', target: r.title }); res.json({ ok: true }) })
// ===== Documentos =====
const editor = z.enum(['visual', 'html']).default('visual')
const doc = z.object({ title, category: z.enum(['Institucional', 'Conduta', 'Orientações']), body, editor, imageUrl: uploadUrl.nullable().optional() })
export const docList = wrap(async (req, res) => { const s = z.object({ q: z.string().max(60).optional(), category: z.string().max(20).optional(), sort: z.enum(['recentes', 'antigos', 'titulo']).default('recentes') }).parse(req.query)
  const order = { recentes: 'd.created_at desc', antigos: 'd.created_at asc', titulo: 'd.title asc' }[s.sort]
  res.json(await q(`select d.id,d.title,d.category,d.image_url image,d.created_at "date",a.nick "by" from documents d join users a on a.id=d.author_id where ($1::text is null or d.title ilike $1) and ($2::text is null or d.category=$2) order by ${order}`, [s.q ? `%${like(s.q)}%` : null, s.category ?? null])) })
export const docGet = wrap(async (req, res) => { const [d] = await q('select d.id,d.title,d.category,d.body,d.image_url image,d.created_at "date",a.nick "by" from documents d join users a on a.id=d.author_id where d.id=$1', [idParam(req)]); if (!d) throw new AppError(404, 'Documento não encontrado.'); res.json(d) })
export const docCreate = wrap(async (req, res) => { const b = doc.parse(req.body); const body = cleanFor(b.editor)(b.body); const r = await createWithMedia(b, body, async (c, img) => (await c.query('insert into documents(title,category,body,author_id,image_url,image_public_id) values($1,$2,$3,$4,$5,$6) returning id', [b.title, b.category, body, req.user.id, img.url, img.publicId])).rows[0]); await audit(null, { req, type: 'Documento', action: 'Criou documento', target: b.title }); res.status(201).json(r) })
export const docUpdate = wrap(async (req, res) => { const b = doc.parse(req.body); const body = cleanFor(b.editor)(b.body); const ok = await withMedia('documents', idParam(req), { imageUrl: b.imageUrl, body }, (c, img) => c.query('update documents set title=$1,category=$2,body=$3,image_url=$5,image_public_id=$6,updated_at=now() where id=$4', [b.title, b.category, body, idParam(req), img.url, img.publicId])); if (!ok) throw new AppError(404, 'Documento não encontrado.'); await audit(null, { req, type: 'Documento', action: 'Editou documento', target: b.title }); res.json({ ok: true }) })
export const docRemove = wrap(async (req, res) => { const r = await removeWithMedia('documents', idParam(req)); if (!r) throw new AppError(404, 'Documento não encontrado.'); await audit(null, { req, type: 'Documento', action: 'Excluiu documento', target: r.title }); res.json({ ok: true }) })
// ===== Scripts (cada script pertence a uma aula) =====
const scr = z.object({ title, lessonId: z.number().int('Escolha a aula da avaliação.'), body, editor, imageUrl: uploadUrl.nullable().optional() })
const lessonOk = async id => { const [l] = await q('select 1 from lessons where id=$1', [id]); if (!l) throw new AppError(400, 'Aula não encontrada.') }
export const scrList = wrap(async (req, res) => { const s = z.object({ q: z.string().max(60).optional(), lesson: z.coerce.number().int().optional() }).parse(req.query)
  res.json(await q(`select s.id,s.title,s.image_url image,l.id "lessonId",l.name lesson from scripts s left join lessons l on l.id=s.lesson_id
    where ($1::text is null or s.title ilike $1) and ($2::int is null or s.lesson_id=$2) order by s.created_at desc`, [s.q ? `%${like(s.q)}%` : null, s.lesson ?? null])) })
export const scrGet = wrap(async (req, res) => { const [s] = await q('select s.id,s.title,s.body,s.image_url image,l.id "lessonId",l.name lesson from scripts s left join lessons l on l.id=s.lesson_id where s.id=$1', [idParam(req)]); if (!s) throw new AppError(404, 'Avaliação não encontrada.'); res.json(s) })
export const scrCreate = wrap(async (req, res) => { const b = scr.parse(req.body); await lessonOk(b.lessonId); const body = cleanFor(b.editor)(b.body); const r = await createWithMedia(b, body, async (c, img) => (await c.query('insert into scripts(title,lesson_id,body,author_id,image_url,image_public_id) values($1,$2,$3,$4,$5,$6) returning id', [b.title, b.lessonId, body, req.user.id, img.url, img.publicId])).rows[0]); await audit(null, { req, type: 'Script', action: 'Criou avaliação', target: b.title }); res.status(201).json(r) })
export const scrUpdate = wrap(async (req, res) => { const b = scr.parse(req.body); await lessonOk(b.lessonId); const body = cleanFor(b.editor)(b.body); const ok = await withMedia('scripts', idParam(req), { imageUrl: b.imageUrl, body }, (c, img) => c.query('update scripts set title=$1,lesson_id=$2,body=$3,image_url=$5,image_public_id=$6,updated_at=now() where id=$4', [b.title, b.lessonId, body, idParam(req), img.url, img.publicId])); if (!ok) throw new AppError(404, 'Avaliação não encontrada.'); await audit(null, { req, type: 'Script', action: 'Editou avaliação', target: b.title }); res.json({ ok: true }) })
export const scrRemove = wrap(async (req, res) => { const r = await removeWithMedia('scripts', idParam(req)); if (!r) throw new AppError(404, 'Avaliação não encontrada.'); await audit(null, { req, type: 'Script', action: 'Excluiu avaliação', target: r.title }); res.json({ ok: true }) })
// Pré-visualização do editor HTML: passa pelo MESMO sanitizador da gravação, então o que se vê é o que será salvo. Nada é gravado.
const previewIn = z.object({ html: z.string().max(200000), editor })
export const contentPreview = wrap(async (req, res) => { const b = previewIn.parse(req.body); res.json({ html: cleanFor(b.editor)(b.html) }) })
