import './helpers/env.js'
import assert from 'node:assert/strict'; import test from 'node:test'
console.info = () => {}; console.warn = () => {}; console.error = () => {}
const { createMediaService, detectImageType, MAX_UPLOAD_BYTES } = await import('../src/services/media.js'); const { createMediaUrls } = await import('../src/utils/media-url.js'); const { createFakeDb, createFakeDriver, PNG } = await import('./helpers/fake-db.js')
const urls = createMediaUrls({ cloudName: 'testcloud', folder: 'system-atlas' })
const setup = () => { const db = createFakeDb(), driver = createFakeDriver(); return { db, driver, s: db.state, media: createMediaService({ db, driver, urls, folder: 'system-atlas' }) } }
const rejects = async (p, status) => { await assert.rejects(p, e => e.status === status, `esperava status ${status}`) }

test('validação REAL do conteúdo: PNG/JPG/GIF/WEBP passam; texto, HTML, SVG, EXE e PNG truncado não', () => {
  assert.equal(detectImageType(PNG), 'png'); assert.equal(detectImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0])), 'jpg'); assert.equal(detectImageType(Buffer.from('GIF89a......')), 'gif'); assert.equal(detectImageType(Buffer.from('RIFF\0\0\0\0WEBPVP8 ')), 'webp')
  for (const bad of [Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), Buffer.from('<html><script>alert(1)</script>'), Buffer.from('MZ\x90\x00'), Buffer.from('89504e47', 'hex'), Buffer.alloc(0), 'png', null]) assert.equal(detectImageType(bad), null)
})
test('upload OK: vai ao Cloudinary na pasta certa, nome aleatório, registra url+public_id no banco', async () => {
  const { media, driver, s } = setup(); const r = await media.upload({ buffer: PNG, userId: 7 })
  assert.match(r.publicId, /^system-atlas\/[a-f0-9]{32}$/); assert.equal(driver.uploads[0].folder, 'system-atlas'); assert.equal(s.media.get(r.publicId).url, r.url); assert.equal(s.media.get(r.publicId).uploaded_by, 7); assert.ok(urls.isImageUrl(r.url))
  assert.notEqual((await media.upload({ buffer: PNG, userId: 7 })).publicId, r.publicId)
})
test('upload rejeita sem chamar o Cloudinary: arquivo fake (extensão de imagem, conteúdo texto), vazio e acima de 3 MB', async () => {
  const { media, driver } = setup()
  await rejects(media.upload({ buffer: Buffer.from('<script>alert(1)</script>.png') }), 400); await rejects(media.upload({ buffer: Buffer.alloc(0) }), 400); await rejects(media.upload({ buffer: Buffer.concat([PNG, Buffer.alloc(MAX_UPLOAD_BYTES)]) }), 413); assert.equal(driver.uploads.length, 0)
})
test('upload sem credenciais configuradas => 503 claro', async () => { const db = createFakeDb(); await rejects(createMediaService({ db, driver: null, urls }).upload({ buffer: PNG }), 503) })
test('falhas do Cloudinary viram erros tratados e NADA é gravado no banco', async () => {
  for (const [http_code, status] of [[400, 400], [401, 503], [403, 503], [500, 502], [undefined, 502]]) { const { media, driver, s } = setup(); driver.failUpload = Object.assign(new Error('boom'), { http_code }); await rejects(media.upload({ buffer: PNG }), status); assert.equal(s.media.size, 0) }
})
test('resposta inesperada do Cloudinary (public_id/URL diferentes) => 502, sem registro', async () => {
  const { media, driver, s } = setup(); driver.tamper = r => ({ ...r, secure_url: 'https://evil.test/x.png' }); await rejects(media.upload({ buffer: PNG }), 502); assert.equal(s.media.size, 0); assert.equal(driver.destroyed.length, 1) // o asset criado por nós é limpo
  driver.tamper = r => ({ ...r, public_id: 'outra-pasta/abc' }); await rejects(media.upload({ buffer: PNG }), 502); assert.equal(driver.destroyed.length, 1) // não apaga o que não é nosso
})
test('banco falha depois do upload => a imagem é apagada do Cloudinary (sem órfã) e o erro é propagado', async () => {
  const { media, driver, s } = setup(); s.failInsertMedia = true; await assert.rejects(media.upload({ buffer: PNG }), /falha simulada/); assert.equal(driver.destroyed.length, 1); assert.equal(driver.destroyed[0], driver.uploads[0].folder + '/' + driver.uploads[0].publicId)
})
test('resolve: aceita só imagem enviada por este sistema (ou legada); rejeita URL externa, de outra conta e inexistente no banco', async () => {
  const { media } = setup(); const up = await media.upload({ buffer: PNG }); const H = '0'.repeat(32)
  assert.deepEqual(await media.resolve(up.url), { url: up.url, publicId: up.publicId }); assert.deepEqual(await media.resolve(null), { url: null, publicId: null }); assert.deepEqual(await media.resolve(`/uploads/${H}.png`), { url: `/uploads/${H}.png`, publicId: null })
  for (const bad of ['https://evil.test/a.png', up.url.replace('testcloud', 'outra'), `https://res.cloudinary.com/testcloud/image/upload/v1/system-atlas/${H}.png`, up.url.replace(/v\d+/, 'v1')]) await rejects(media.resolve(bad), 400)
})
test('checkInline: <img> no texto precisa ser de upload nosso', async () => {
  const { media } = setup(); const up = await media.upload({ buffer: PNG }); await media.checkInline(`<p><img src="${up.url}"></p>`); await media.checkInline('<p>sem imagem</p>')
  await rejects(media.checkInline(`<img src="https://res.cloudinary.com/testcloud/image/upload/v1/system-atlas/${'1'.repeat(32)}.png">`), 400)
})
test('release: apaga quando ninguém usa; mantém quando outro registro usa; ignora ids fora da nossa pasta', async () => {
  const { media, driver, s } = setup(); const a = await media.upload({ buffer: PNG }), b = await media.upload({ buffer: PNG })
  s.pub.set(1, { id: 1, body: '', image_public_id: b.publicId })
  const r = await media.release([a.publicId, b.publicId, 'outra-pasta/x', `${'a'.repeat(32)}`, null, a.publicId]); assert.deepEqual(r.deleted, [a.publicId]); assert.deepEqual(r.kept, [b.publicId]); assert.deepEqual(driver.destroyed, [a.publicId]); assert.ok(!s.media.has(a.publicId) && s.media.has(b.publicId))
})
test('release também considera imagem usada DENTRO do texto de outro registro e nas configurações', async () => {
  const { media, driver, s } = setup(); const a = await media.upload({ buffer: PNG }), b = await media.upload({ buffer: PNG })
  s.doc.set(1, { id: 1, body: `<img src="${a.url}">`, image_public_id: null }); s.settings.logo_url = b.url; await media.release([a.publicId, b.publicId]); assert.equal(driver.destroyed.length, 0)
})
test('falha ao apagar não derruba nada: registro vai para a fila e é refeito depois (retryQueue)', async () => {
  const { media, driver, s } = setup(); const a = await media.upload({ buffer: PNG }); driver.failDestroy = true
  const r = await media.release([a.publicId]); assert.deepEqual(r.queued, [a.publicId]); assert.ok(s.queue.has(a.publicId)); assert.ok(s.media.has(a.publicId))
  driver.failDestroy = false; assert.deepEqual(await media.retryQueue(), { pending: 1, deleted: 1 }); assert.equal(s.queue.size, 0); assert.equal(s.media.size, 0)
})
test('"not found" no Cloudinary conta como apagado; resposta estranha vira nova tentativa', async () => {
  const { media, driver, s } = setup(); const a = await media.upload({ buffer: PNG }); driver.destroyResult = 'not found'; assert.equal((await media.release([a.publicId])).deleted.length, 1)
  const b = await media.upload({ buffer: PNG }); driver.destroyResult = 'error'; assert.equal((await media.release([b.publicId])).queued.length, 1); assert.ok(s.queue.has(b.publicId))
})
test('sweepOrphans: só apaga uploads com mais de 48h que ninguém usa', async () => {
  const { media, driver, s } = setup(); const old1 = await media.upload({ buffer: PNG }), old2 = await media.upload({ buffer: PNG }), fresh = await media.upload({ buffer: PNG })
  for (const x of [old1, old2]) s.media.get(x.publicId).created_at = new Date(Date.now() - 49 * 3600e3); s.pub.set(1, { id: 1, body: '', image_public_id: old2.publicId })
  const r = await media.sweepOrphans(); assert.deepEqual(driver.destroyed, [old1.publicId]); assert.equal(r.deleted, 1); assert.equal(r.kept, 1); assert.ok(s.media.has(fresh.publicId))
})
