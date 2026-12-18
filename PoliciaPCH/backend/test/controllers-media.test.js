import './helpers/env.js'
import assert from 'node:assert/strict'; import test, { beforeEach } from 'node:test'
console.info = () => {}; console.warn = () => {}; console.error = () => {}
const { pool } = await import('../src/config/database.js'); const { cloudinaryDriver } = await import('../src/services/media.js'); const { createFakeDb, createFakeDriver, PNG } = await import('./helpers/fake-db.js')
const content = await import('../src/controllers/content.controller.js'); const divs = await import('../src/controllers/divisions.controller.js'); const settings = await import('../src/controllers/settings.controller.js'); const { upload } = await import('../src/controllers/uploads.controller.js')
let db, drv
beforeEach(() => { db = createFakeDb(); drv = createFakeDriver(); pool.query = db.query; pool.connect = db.connect; cloudinaryDriver.upload = drv.upload; cloudinaryDriver.destroy = drv.destroy; Object.defineProperty(drv, 'x', { value: 1, configurable: true }) })
const call = async (h, { body, params = {}, query = {} } = {}) => { const out = { status: 200, json: null, err: null }
  const res = { status(c) { out.status = c; return this }, json(j) { out.json = j; return this } }; await h({ body, params, query, user: { id: 1, nick: 'Admin' }, clientIp: '203.0.113.5', get: () => '' }, res, e => { out.err = e }); return out }
const up = async () => { const o = await call(upload_, { file: PNG }); return o.json } // (substituído abaixo)
const upload_ = (req, res, next) => upload({ ...req, file: { buffer: PNG } }, res, next)
const newImage = async () => { const o = await call(upload_); assert.equal(o.status, 201); return o.json }
const pubBody = (img, extra = {}) => ({ title: 'Titulo teste', summary: 'Resumo teste', body: '<p>oi</p>', imageUrl: img?.url ?? null, important: false, ...extra })

test('POST /uploads: devolve { url, publicId } e registra auditoria', async () => { const r = await newImage(); assert.match(r.publicId, /^system-atlas\//); assert.ok(r.url.startsWith('https://res.cloudinary.com/testcloud/')); assert.equal(db.state.audit.length, 1); assert.ok(db.state.media.has(r.publicId)) })
test('POST /uploads: sem arquivo => 400; arquivo falso => 400 e nada vai ao Cloudinary', async () => {
  assert.equal((await call(upload, {})).err.status, 400); assert.equal((await call((rq, rs, n) => upload({ ...rq, file: { buffer: Buffer.from('<svg onload=alert(1)>') } }, rs, n))).err.status, 400); assert.equal(drv.uploads.length, 0)
})
test('publicação: cria com imagem => grava url E public_id; leitura devolve a URL', async () => {
  const img = await newImage(); const c = await call(content.pubCreate, { body: pubBody(img) }); assert.equal(c.status, 201); const row = db.state.pub.get(c.json.id); assert.equal(row.image_url, img.url); assert.equal(row.image_public_id, img.publicId)
})
test('publicação: SUBSTITUIR imagem apaga a antiga no Cloudinary; manter a mesma não apaga nada', async () => {
  const a = await newImage(); const c = await call(content.pubCreate, { body: pubBody(a) }); const id = String(c.json.id)
  assert.equal((await call(content.pubUpdate, { params: { id }, body: pubBody(a, { title: 'Outro titulo' }) })).status, 200); assert.equal(drv.destroyed.length, 0)
  const b = await newImage(); assert.equal((await call(content.pubUpdate, { params: { id }, body: pubBody(b) })).status, 200); assert.deepEqual(drv.destroyed, [a.publicId]); assert.equal(db.state.pub.get(Number(id)).image_public_id, b.publicId); assert.ok(!db.state.media.has(a.publicId))
})
test('publicação: REMOVER a imagem (null) apaga do Cloudinary; EXCLUIR a publicação apaga capa e imagens do texto', async () => {
  const a = await newImage(), inl = await newImage(); const c = await call(content.pubCreate, { body: pubBody(a, { body: `<p><img src="${inl.url}"></p>` }) }); const id = String(c.json.id)
  assert.equal((await call(content.pubUpdate, { params: { id }, body: pubBody(null, { body: `<p><img src="${inl.url}"></p>` }) })).status, 200); assert.deepEqual(drv.destroyed, [a.publicId])
  assert.equal((await call(content.pubRemove, { params: { id } })).status, 200); assert.deepEqual(drv.destroyed.sort(), [a.publicId, inl.publicId].sort()); assert.equal(db.state.pub.size, 0)
})
test('imagem inline removida do texto na edição é apagada; imagem usada por OUTRO registro não é apagada', async () => {
  const shared = await newImage(); const p1 = await call(content.pubCreate, { body: pubBody(null, { body: `<img src="${shared.url}">` }) }); await call(content.docCreate, { body: { title: 'Doc teste', category: 'Conduta', body: `<img src="${shared.url}">`, imageUrl: null } })
  assert.equal((await call(content.pubRemove, { params: { id: String(p1.json.id) } })).status, 200); assert.equal(drv.destroyed.length, 0); assert.ok(db.state.media.has(shared.publicId))
})
test('URL de imagem forjada/externa é recusada (400) e nada é gravado', async () => {
  for (const imageUrl of ['https://evil.test/a.png', `https://res.cloudinary.com/testcloud/image/upload/v1/system-atlas/${'2'.repeat(32)}.png`]) { const r = await call(content.pubCreate, { body: pubBody({ url: imageUrl }) }); assert.ok(r.err, imageUrl); assert.equal(db.state.pub.size, 0) }
  const r = await call(content.pubCreate, { body: pubBody(null, { body: `<img src="https://res.cloudinary.com/testcloud/image/upload/v1/system-atlas/${'3'.repeat(32)}.png">` }) }); assert.equal(r.err?.status, 400)
})
test('falha do Cloudinary ao apagar NÃO quebra a requisição nem o banco; entra na fila de nova tentativa', async () => {
  const a = await newImage(); const c = await call(content.pubCreate, { body: pubBody(a) }); drv.failDestroy = true
  const r = await call(content.pubRemove, { params: { id: String(c.json.id) } }); assert.equal(r.status, 200); assert.equal(r.err, null); assert.equal(db.state.pub.size, 0); assert.ok(db.state.queue.has(a.publicId))
})
test('imagens LEGADAS (/uploads/...) continuam válidas e não são apagadas no Cloudinary', async () => {
  const legacy = `/uploads/${'4'.repeat(32)}.png`; const c = await call(content.pubCreate, { body: pubBody({ url: legacy }) }); assert.equal(c.status, 201); assert.equal(db.state.pub.get(c.json.id).image_public_id, null)
  assert.equal((await call(content.pubRemove, { params: { id: String(c.json.id) } })).status, 200); assert.equal(drv.destroyed.length, 0)
})
test('documento e script: troca e exclusão limpam o Cloudinary (parâmetros SQL na ordem certa)', async () => {
  const a = await newImage(), b = await newImage(); db.state.nextId = 100
  const d = await call(content.docCreate, { body: { title: 'Doc teste', category: 'Conduta', body: '<p>x</p>', imageUrl: a.url } }); await call(content.docUpdate, { params: { id: String(d.json.id) }, body: { title: 'Doc teste 2', category: 'Conduta', body: '<p>x</p>', imageUrl: b.url } })
  assert.deepEqual(drv.destroyed, [a.publicId]); assert.equal(db.state.doc.get(d.json.id).image_public_id, b.publicId); await call(content.docRemove, { params: { id: String(d.json.id) } }); assert.deepEqual(drv.destroyed, [a.publicId, b.publicId])
  const c = await newImage(); db.state.lessons = true
  const lessonOk = db.query; db.query = async (t, p) => /from lessons where id/.test(t) ? { rows: [{}], rowCount: 1 } : lessonOk(t, p); pool.query = db.query
  const s = await call(content.scrCreate, { body: { title: 'Script teste', lessonId: 1, body: '<p>x</p>', imageUrl: c.url } }); assert.equal(s.status, 201); await call(content.scrRemove, { params: { id: String(s.json.id) } }); assert.ok(drv.destroyed.includes(c.publicId))
})
test('divisão: trocar/remover imagem e excluir a divisão apagam a imagem antiga', async () => {
  const a = await newImage(), b = await newImage(); db.state.div.set(5, { name: 'Div', description: '', image_url: a.url, image_public_id: a.publicId })
  assert.equal((await call(divs.update, { params: { id: '5' }, body: { imageUrl: b.url } })).status, 200); assert.deepEqual(drv.destroyed, [a.publicId]); assert.equal(db.state.div.get(5).image_public_id, b.publicId)
  assert.equal((await call(divs.update, { params: { id: '5' }, body: { description: 'so texto' } })).status, 200); assert.equal(drv.destroyed.length, 1) // sem imageUrl no corpo: imagem intocada
  assert.equal((await call(divs.remove, { params: { id: '5' } })).status, 200); assert.deepEqual(drv.destroyed, [a.publicId, b.publicId])
})
test('configurações: logotipo/fundo/favicon — trocar, manter e remover; imagens antigas são apagadas', async () => {
  const logo = await newImage(), bg = await newImage(), logo2 = await newImage(); const base = { systemName: 'ATLAS', institutionalText: 'x', primaryColor: '#1E463A', secondaryColor: '#2F6F5E' }
  assert.equal((await call(settings.update, { body: { ...base, logoUrl: logo.url, loginBgUrl: bg.url } })).status, 200); assert.equal(db.state.settings.logo_public_id, logo.publicId); assert.equal(drv.destroyed.length, 0)
  assert.equal((await call(settings.update, { body: { ...base, logoUrl: logo2.url } })).status, 200); assert.deepEqual(drv.destroyed, [logo.publicId]); assert.equal(db.state.settings.login_bg_public_id, bg.publicId) // fundo não enviado = mantido
  assert.equal((await call(settings.update, { body: { ...base, loginBgUrl: null } })).status, 200); assert.deepEqual(drv.destroyed, [logo.publicId, bg.publicId]); assert.equal(db.state.settings.login_bg_url, null)
})
test('banners de perfil: adicionar guarda url+public_id; remover apaga no Cloudinary', async () => {
  const img = await newImage(); const a = await call(settings.addProfileBanner, { body: { name: 'Banner 1', imageUrl: img.url } }); assert.equal(a.status, 201); assert.equal(db.state.banners.get(a.json.banner.id).image_public_id, img.publicId)
  assert.equal((await call(settings.removeProfileBanner, { params: { id: String(a.json.banner.id) } })).status, 200); assert.deepEqual(drv.destroyed, [img.publicId]); assert.equal((await call(settings.removeProfileBanner, { params: { id: '999' } })).err.status, 404)
  assert.ok((await call(settings.addProfileBanner, { body: { name: 'B2', imageUrl: 'https://evil.test/x.png' } })).err)
})
