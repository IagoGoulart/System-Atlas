import crypto from 'node:crypto'
import { env } from '../config/env.js'; import { pool } from '../config/database.js'; import { AppError } from '../utils/http.js'; import { createMediaUrls, mediaUrls } from '../utils/media-url.js'
// Armazenamento de imagens no Cloudinary. As credenciais existem SÓ aqui, no backend (variáveis de ambiente).
// O banco guarda a URL e o public_id; a tabela media_files registra tudo o que o sistema enviou.
export const MAX_UPLOAD_BYTES = 3 * 1024 * 1024
export const ALLOWED_FORMATS = ['png', 'jpg', 'gif', 'webp']
export const ORPHAN_GRACE_HOURS = 48
// Detecta o tipo pelo CONTEÚDO do arquivo (não pelo nome nem pelo tipo informado pelo navegador).
const SIG = [['png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]], ['jpg', [0xff, 0xd8, 0xff]], ['gif', [0x47, 0x49, 0x46, 0x38]]]
export const detectImageType = b => { if (!Buffer.isBuffer(b)) return null; for (const [e, s] of SIG) if (s.every((x, i) => b[i] === x)) return e; if (b.length > 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp'; return null }

const log = (level, event, extra = {}) => console[level](JSON.stringify({ event, ...extra }))

// Driver real: SDK oficial `cloudinary`, carregado só quando precisa (e configurado só com variáveis do backend).
export function createCloudinaryDriver({ cloudName, apiKey, apiSecret }) {
  let sdk
  const load = async () => {
    if (!sdk) { const mod = await import('cloudinary'); sdk = mod.v2 ?? mod.default?.v2; sdk.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true }) }
    return sdk
  }
  return {
    async upload(buffer, { folder, publicId }) {
      const cld = await load()
      return new Promise((resolve, reject) => {
        const stream = cld.uploader.upload_stream({ resource_type: 'image', type: 'upload', folder, public_id: publicId, overwrite: false, unique_filename: false, use_filename: false,
          allowed_formats: ALLOWED_FORMATS, transformation: [{ width: 2560, height: 2560, crop: 'limit' }], timeout: 30000 }, (err, result) => err ? reject(err) : resolve(result))
        stream.end(buffer)
      })
    },
    warm: () => load().catch(() => {}),
    async destroy(publicId) { const cld = await load(); return cld.uploader.destroy(publicId, { resource_type: 'image', type: 'upload', invalidate: true }) }
  }
}

export function createMediaService({ db, driver, urls = mediaUrls, folder = env.CLOUDINARY_FOLDER, enabled = Boolean(driver) }) {
  const need = () => { if (!enabled || !driver) throw new AppError(503, 'O armazenamento de imagens não está configurado.') }
  const mapUploadError = e => {
    const code = e?.http_code ?? e?.error?.http_code
    log('error', 'media_upload_failed', { httpCode: code ?? null, message: String(e?.message || e).slice(0, 200) })
    if (code === 400) return new AppError(400, 'Imagem inválida, corrompida ou em formato não permitido. Use PNG, JPG, GIF ou WEBP.')
    if (code === 401 || code === 403) return new AppError(503, 'O armazenamento de imagens está indisponível no momento.')
    return new AppError(502, 'Não foi possível enviar a imagem agora. Tente de novo.')
  }

  // Uma imagem do banco está em uso? Confere colunas de imagem E <img> dentro dos textos e das configurações.
  async function isReferenced(publicId, runner = db) {
    const { rows: [r] } = await runner.query(`select (
      exists(select 1 from publications where image_public_id=$1 or position($1 in body)>0) or exists(select 1 from documents where image_public_id=$1 or position($1 in body)>0)
      or exists(select 1 from scripts where image_public_id=$1 or position($1 in body)>0) or exists(select 1 from divisions where image_public_id=$1)
      or exists(select 1 from profile_banners where image_public_id=$1) or exists(select 1 from settings where position($1 in value::text)>0)) used`, [publicId])
    return Boolean(r?.used)
  }
  const enqueue = async (publicId, message) => {
    try { await db.query(`insert into media_cleanup_queue(public_id,last_error) values($1,$2) on conflict (public_id) do update set attempts=media_cleanup_queue.attempts+1,last_error=excluded.last_error,
      next_attempt_at=now()+least(power(2,media_cleanup_queue.attempts+1),1440)*interval '1 minute'`, [publicId, String(message).slice(0, 300)]) } catch (e) { log('error', 'media_cleanup_enqueue_failed', { publicId, message: e.message }) }
  }
  // Apaga no Cloudinary. true = apagou (ou já não existia); false = falhou e ficou na fila para nova tentativa. Nunca lança.
  async function destroyAsset(publicId) {
    if (!urls.isOwnPublicId(publicId) || !driver) return false
    try {
      const r = await driver.destroy(publicId)
      if (r?.result !== 'ok' && r?.result !== 'not found') throw new Error(`resposta inesperada do Cloudinary: ${r?.result}`)
      await db.query('delete from media_files where public_id=$1', [publicId]); await db.query('delete from media_cleanup_queue where public_id=$1', [publicId])
      return true
    } catch (e) { log('error', 'media_destroy_failed', { publicId, message: String(e?.message || e).slice(0, 200) }); await enqueue(publicId, e?.message || e); return false }
  }

  return {
    enabled, isReferenced, destroyAsset,
    async upload({ buffer, userId }) {
      need()
      if (!buffer?.length) throw new AppError(400, 'Envie uma imagem.')
      if (buffer.length > MAX_UPLOAD_BYTES) throw new AppError(413, 'Imagem muito grande (máximo 3 MB).')
      if (!detectImageType(buffer)) throw new AppError(400, 'Formato não permitido. Use PNG, JPG, GIF ou WEBP.')
      const name = crypto.randomBytes(16).toString('hex'); let res; const t0 = Date.now()
      try { res = await driver.upload(buffer, { folder, publicId: name }) } catch (e) { throw mapUploadError(e) }
      const cloudinaryMs = Date.now() - t0 // se este número for ~4-5 s, o gargalo é o Cloudinary (rede/região ou transformação), não o seu código
      const expectedId = `${folder}/${name}`
      if (res?.public_id !== expectedId || urls.publicIdFromUrl(res?.secure_url) !== expectedId) { // resposta inesperada: não guarda nada e limpa o que foi criado
        log('error', 'media_upload_unexpected_response', { expectedId, got: String(res?.public_id).slice(0, 120) }); if (res?.public_id === expectedId) await destroyAsset(expectedId)
        throw new AppError(502, 'Não foi possível enviar a imagem agora. Tente de novo.')
      }
      try { await db.query('insert into media_files(public_id,url,format,bytes,width,height,uploaded_by) values($1,$2,$3,$4,$5,$6,$7)', [expectedId, res.secure_url, res.format ?? null, res.bytes ?? null, res.width ?? null, res.height ?? null, userId ?? null]) }
      catch (e) { await destroyAsset(expectedId); throw e } // o banco falhou: não deixa a imagem órfã no Cloudinary (se a limpeza falhar, vai para a fila)
      log('info', 'media_upload_timing', { bytes: buffer.length, cloudinaryMs, dbMs: Date.now() - t0 - cloudinaryMs })
      return { url: res.secure_url, publicId: expectedId, bytes: res.bytes ?? null, format: res.format ?? null }
    },
    // Valida uma URL recebida do cliente. Devolve { url, publicId } para gravar no banco (publicId = null no legado/sem imagem).
    async resolve(url, runner = db) {
      if (url === null || url === undefined) return { url: null, publicId: null }
      if (urls.isLegacyUrl(url)) return { url, publicId: null }
      const id = urls.publicIdFromUrl(url); if (!id) throw new AppError(400, 'Imagem inválida.')
      const { rows: [row] } = await runner.query('select url from media_files where public_id=$1', [id])
      if (!row || row.url !== url) throw new AppError(400, 'Imagem inválida. Envie a imagem de novo.')
      return { url, publicId: id }
    },
    // <img> dentro de textos: só aceita imagens que este sistema enviou (ou legadas)
    async checkInline(html, runner = db) {
      const ids = urls.publicIdsInHtml(html); if (!ids.length) return
      const { rows } = await runner.query('select public_id from media_files where public_id=any($1)', [ids])
      if (rows.length !== ids.length) throw new AppError(400, 'O texto tem uma imagem inválida. Envie a imagem de novo pelo editor.')
    },
    idsOf: (publicId, html) => [...new Set([publicId, ...urls.publicIdsInHtml(html)].filter(Boolean))],
    // Depois do COMMIT: apaga o que deixou de ser usado. Nunca lança (falha vai para a fila de nova tentativa).
    async release(ids) {
      const out = { deleted: [], kept: [], queued: [] }
      for (const id of [...new Set(ids || [])].filter(urls.isOwnPublicId)) {
        try { if (await isReferenced(id)) out.kept.push(id); else (await destroyAsset(id) ? out.deleted : out.queued).push(id) }
        catch (e) { log('error', 'media_release_failed', { publicId: id, message: e.message }); await enqueue(id, e.message); out.queued.push(id) }
      }
      return out
    },
    releaseRemoved(oldIds, newIds) { const keep = new Set(newIds); return this.release(oldIds.filter(id => !keep.has(id))) },
    async retryQueue(limit = 50) {
      const { rows } = await db.query('select public_id from media_cleanup_queue where next_attempt_at<=now() order by created_at limit $1', [limit]); let done = 0
      for (const { public_id: id } of rows) { if (await isReferenced(id)) { await db.query('delete from media_cleanup_queue where public_id=$1', [id]); continue } if (await destroyAsset(id)) done++ }
      return { pending: rows.length, deleted: done }
    },
    // Opcional (MEDIA_ORPHAN_SWEEP=on): imagens enviadas há mais de 48h que nenhum registro usa (ex.: upload abandonado no editor).
    async sweepOrphans(limit = 100) {
      const { rows } = await db.query(`select public_id from media_files where created_at<now()-($1::int*interval '1 hour') order by created_at limit $2`, [ORPHAN_GRACE_HOURS, limit])
      const r = await this.release(rows.map(x => x.public_id)); return { checked: rows.length, deleted: r.deleted.length, kept: r.kept.length, queued: r.queued.length }
    }
  }
}

export const cloudinaryDriver = env.CLOUDINARY_CLOUD_NAME ? createCloudinaryDriver({ cloudName: env.CLOUDINARY_CLOUD_NAME, apiKey: env.CLOUDINARY_API_KEY, apiSecret: env.CLOUDINARY_API_SECRET }) : null
export const media = createMediaService({ db: pool, driver: cloudinaryDriver })
export { createMediaUrls }
