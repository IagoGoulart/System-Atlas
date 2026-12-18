import fs from 'node:fs/promises'; import path from 'node:path'
import { detectImageType } from './media.js'
// Migra as imagens antigas (/uploads/<hex>.<ext>, disco local) para o Cloudinary, SEM apagar nada:
// o arquivo local fica onde está e a linha só muda de endereço depois que o upload deu certo. Pode rodar de novo (idempotente).
const IMG_TABLES = ['publications', 'documents', 'scripts', 'divisions', 'profile_banners'] // literais do código
const BODY_TABLES = ['publications', 'documents', 'scripts']
const SLOTS = [['logo_url', 'logo_public_id'], ['login_bg_url', 'login_bg_public_id'], ['favicon_url', 'favicon_public_id']]
const NAME_RE = /\/uploads\/([a-f0-9]{32}\.(?:png|jpg|gif|webp))/g

export async function migrateLegacyUploads({ db, tx, driver, urls, folder, dir, apply = false, readFile = fs.readFile, log = () => {} }) {
  const names = new Set(); const grab = text => { for (const m of String(text ?? '').matchAll(NAME_RE)) names.add(m[1]) }
  for (const t of IMG_TABLES) for (const r of (await db.query(`select distinct image_url u from ${t} where image_url like '/uploads/%'`)).rows) grab(r.u)
  for (const t of BODY_TABLES) for (const r of (await db.query(`select body from ${t} where position('/uploads/' in body)>0`)).rows) grab(r.body)
  for (const r of (await db.query("select value::text v from settings where key='general'")).rows) grab(r.v)

  const report = { referenced: names.size, planned: [], migrated: [], missing: [], invalid: [], failed: [] }
  for (const name of [...names].sort()) {
    const hex = name.split('.')[0]; const legacy = `/uploads/${name}`
    const buf = await readFile(path.join(dir, name)).catch(() => null)
    if (!buf) { report.missing.push(name); continue } // referenciada no banco, mas o arquivo não está nesta pasta (ex.: disco do Render já apagado)
    if (!detectImageType(buf)) { report.invalid.push(name); continue }
    if (!apply) { report.planned.push(name); continue }
    try {
      const res = await driver.upload(buf, { folder, publicId: hex }); const id = `${folder}/${hex}`
      if (res?.public_id !== id || urls.publicIdFromUrl(res?.secure_url) !== id) throw new Error('resposta inesperada do Cloudinary')
      await tx(async c => {
        await c.query('insert into media_files(public_id,url,format,bytes,width,height) values($1,$2,$3,$4,$5,$6) on conflict (public_id) do nothing', [id, res.secure_url, res.format ?? null, res.bytes ?? null, res.width ?? null, res.height ?? null])
        for (const t of IMG_TABLES) await c.query(`update ${t} set image_url=$1,image_public_id=$2 where image_url=$3`, [res.secure_url, id, legacy])
        for (const t of BODY_TABLES) await c.query(`update ${t} set body=replace(body,$1,$2) where position($1 in body)>0`, [legacy, res.secure_url])
        const { rows: [s] } = await c.query("select value from settings where key='general' for update")
        if (s) { const v = { ...s.value }; let changed = false; for (const [u, i] of SLOTS) if (v[u] === legacy) { v[u] = res.secure_url; v[i] = id; changed = true }
          if (changed) await c.query("update settings set value=$1 where key='general'", [JSON.stringify(v)]) }
      })
      report.migrated.push(name); try { log(`migrada: ${name}`) } catch { /* log nunca invalida uma migração já gravada */ }
    } catch (e) { report.failed.push({ name, message: String(e?.message || e).slice(0, 200) }) }
  }
  return report
}
