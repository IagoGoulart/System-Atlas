import './helpers/env.js'
import assert from 'node:assert/strict'; import test from 'node:test'
console.info = () => {}; console.warn = () => {}; console.error = () => {}
const { migrateLegacyUploads } = await import('../src/services/legacy-migration.js'); const { createMediaUrls } = await import('../src/utils/media-url.js'); const { createFakeDriver, PNG } = await import('./helpers/fake-db.js')
const urls = createMediaUrls({ cloudName: 'testcloud', folder: 'system-atlas' }); const A = 'a'.repeat(32), B = 'b'.repeat(32), C = 'c'.repeat(32), D = 'd'.repeat(32)
function harness(files) {
  const sqlLog = []; const settings = { logo_url: `/uploads/${D}.png` }
  const db = { async query(t) { const q = t.replace(/\s+/g, ' ')
    if (/from publications where image_url like/.test(q)) return { rows: [{ u: `/uploads/${A}.png` }] }; if (/from (documents|scripts|divisions|profile_banners) where image_url like/.test(q)) return { rows: [] }
    if (/from publications where position/.test(q)) return { rows: [{ body: `<img src="/uploads/${B}.png"><img src="/uploads/${C}.png">` }] }; if (/where position/.test(q)) return { rows: [] }
    if (/from settings/.test(q)) return { rows: [{ v: JSON.stringify(settings) }] }; throw new Error('SQL? ' + q) } }
  const tx = async fn => fn({ async query(t, p) { sqlLog.push([t.replace(/\s+/g, ' ').slice(0, 60), p]); if (/select value from settings/.test(t)) return { rows: [{ value: settings }] }; return { rows: [] } } })
  const readFile = async f => { const name = f.split('/').pop(); if (files[name]) return files[name]; throw new Error('ENOENT') }
  return { db, tx, readFile, sqlLog, driver: createFakeDriver() }
}
const files = { [`${A}.png`]: PNG, [`${B}.png`]: Buffer.from('<script>alert(1)</script>'), [`${D}.png`]: PNG } // C ausente; B não é imagem
test('simulação (padrão): lista o que seria migrado e NÃO altera nada (sem upload, sem escrita)', async () => {
  const h = harness(files); const r = await migrateLegacyUploads({ ...h, urls, folder: 'system-atlas', dir: '/x' }); assert.equal(r.referenced, 4); assert.deepEqual(r.planned, [`${A}.png`, `${D}.png`]); assert.deepEqual(r.missing, [`${C}.png`]); assert.deepEqual(r.invalid, [`${B}.png`]); assert.equal(h.driver.uploads.length, 0); assert.equal(h.sqlLog.length, 0)
})
test('--apply: envia só os válidos, grava media_files e reescreve colunas, textos e configurações; arquivos ausentes ficam intactos', async () => {
  const h = harness(files); const r = await migrateLegacyUploads({ ...h, urls, folder: 'system-atlas', dir: '/x', apply: true }); assert.deepEqual(r.migrated, [`${A}.png`, `${D}.png`]); assert.equal(r.failed.length, 0, JSON.stringify(r.failed)); assert.equal(h.driver.uploads.length, 2); assert.equal(h.driver.uploads[0].publicId, A) // mesmo nome-base: reexecução é idempotente
  const sql = h.sqlLog.map(l => l[0]).join('\n'); assert.match(sql, /insert into media_files/); assert.match(sql, /update publications set image_url/); assert.match(sql, /update publications set body=replace/); assert.match(sql, /update settings set value/); assert.ok(!/delete/i.test(sql)) // nunca apaga nada
  const upd = h.sqlLog.find(l => l[0].startsWith('update settings')); assert.equal(JSON.parse(upd[1][0]).logo_public_id, `system-atlas/${D}`)
})
test('falha no Cloudinary é relatada e não interrompe os demais', async () => { const h = harness(files); h.driver.failUpload = new Error('fora do ar'); const r = await migrateLegacyUploads({ ...h, urls, folder: 'system-atlas', dir: '/x', apply: true }); assert.equal(r.failed.length, 2); assert.equal(r.migrated.length, 0); assert.equal(h.sqlLog.length, 0) })
