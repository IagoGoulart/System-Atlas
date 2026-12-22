import './helpers/env.js'
import assert from 'node:assert/strict'; import test, { beforeEach } from 'node:test'
console.info = () => {}; console.warn = () => {}; console.error = () => {}
const { pool } = await import('../src/config/database.js'); const { cloudinaryDriver } = await import('../src/services/media.js'); const { createFakeDb, createFakeDriver } = await import('./helpers/fake-db.js')
const content = await import('../src/controllers/content.controller.js')
let db, drv
beforeEach(() => {
  db = createFakeDb(); drv = createFakeDriver(); const base = db.query
  pool.query = (text, p) => /^\s*select 1 from lessons where id=\$1/.test(text) ? Promise.resolve({ rows: [{ '?column?': 1 }], rowCount: 1 }) : base(text, p) // a aula do script existe
  pool.connect = db.connect; cloudinaryDriver.upload = drv.upload; cloudinaryDriver.destroy = drv.destroy
})
const call = async (h, { body, params = {}, query = {} } = {}) => { const out = { status: 200, json: null, err: null }
  const res = { status(c) { out.status = c; return this }, json(j) { out.json = j; return this } }; await h({ body, params, query, user: { id: 1, nick: 'Admin' }, clientIp: '203.0.113.5', get: () => '' }, res, e => { out.err = e }); return out }
const RICH = '<h1>Regras</h1><p onclick="alert(1)">texto</p><table><tr><td style="color:#f00;position:fixed">a</td></tr></table><script>alert(1)</script><div class="doc-callout btn">c</div>'
const docIn = (extra = {}) => ({ title: 'Documento de teste', category: 'Conduta', body: RICH, imageUrl: null, ...extra })
const scrIn = (extra = {}) => ({ title: 'Script de teste', lessonId: 1, body: RICH, imageUrl: null, ...extra })

test('documento com editor "html": grava o HTML avançado já sanitizado (tabela e título ficam; script, evento e position somem)', async () => {
  const c = await call(content.docCreate, { body: docIn({ editor: 'html' }) }); assert.equal(c.status, 201); const b = db.state.doc.get(c.json.id).body
  assert.ok(b.includes('<h1>Regras</h1>') && b.includes('<table>') && b.includes('doc-callout') && b.includes('color:#f00'))
  for (const bad of ['<script', 'alert', 'onclick', 'position', 'btn']) assert.ok(!b.includes(bad), `${bad}: ${b}`)
})
test('documento SEM o campo editor (cliente antigo/cache) ou com "visual": sanitizador antigo, exatamente como antes', async () => {
  for (const extra of [{}, { editor: 'visual' }]) { const c = await call(content.docCreate, { body: docIn(extra) }); assert.equal(c.status, 201); const b = db.state.doc.get(c.json.id).body
    assert.ok(!b.includes('<table') && !b.includes('<h1') && !b.includes('<script') && !b.includes('doc-callout'), b); assert.ok(b.includes('<p>texto</p>')) }
})
test('editor inválido é rejeitado (não cai silenciosamente em outro modo)', async () => {
  for (const editor of ['raw', 'HTML', 1, null, {}]) { const c = await call(content.docCreate, { body: docIn({ editor }) }); assert.ok(c.err, `aceitou ${JSON.stringify(editor)}`); assert.equal(db.state.doc.size, 0) }
})
test('editar: o editor usado na edição é o que manda (html mantém a tabela; visual a remove)', async () => {
  const id = String((await call(content.docCreate, { body: docIn({ editor: 'html' }) })).json.id)
  assert.equal((await call(content.docUpdate, { params: { id }, body: docIn({ editor: 'html', title: 'Novo título' }) })).status, 200); assert.ok(db.state.doc.get(Number(id)).body.includes('<table>'))
  assert.equal((await call(content.docUpdate, { params: { id }, body: docIn({ editor: 'visual' }) })).status, 200); assert.ok(!db.state.doc.get(Number(id)).body.includes('<table'))
})
test('script: mesma regra (html avançado / visual / ausente)', async () => {
  const h = await call(content.scrCreate, { body: scrIn({ editor: 'html' }) }); assert.equal(h.status, 201); assert.ok(db.state.scr.get(h.json.id).body.includes('<table>') && !db.state.scr.get(h.json.id).body.includes('<script'))
  const v = await call(content.scrCreate, { body: scrIn() }); assert.equal(v.status, 201); assert.ok(!db.state.scr.get(v.json.id).body.includes('<table'))
  const u = await call(content.scrUpdate, { params: { id: String(h.json.id) }, body: scrIn({ editor: 'html', title: 'Outro' }) }); assert.equal(u.status, 200); assert.ok(db.state.scr.get(h.json.id).body.includes('<h1>'))
})
test('salvar de novo o corpo que o editor reabre NÃO muda nada (ids com prefixo não acumulam, nada é perdido a cada edição)', async () => {
  const body = '<div id="cot-progressao" style="background:#102943;color:#ffffff;padding:10px"><a href="#cot-progressao">ir</a><table><tr><td style="border:1px solid #111">a</td></tr></table></div>'
  const c = await call(content.docCreate, { body: docIn({ editor: 'html', body }) }); assert.equal(c.status, 201); const id = String(c.json.id); const first = db.state.doc.get(Number(id)).body
  for (let i = 0; i < 5; i++) { const u = await call(content.docUpdate, { params: { id }, body: docIn({ editor: 'html', body: db.state.doc.get(Number(id)).body }) }); assert.equal(u.status, 200) }
  assert.equal(db.state.doc.get(Number(id)).body, first); assert.ok(!/d-d-/.test(first) && first.includes('id="d-cot-progressao"'))
})
test('publicações NÃO mudam: continuam com o sanitizador antigo e ignoram qualquer campo editor', async () => {
  const c = await call(content.pubCreate, { body: { title: 'Titulo teste', summary: 'Resumo teste', body: RICH, editor: 'html', imageUrl: null, important: false } }); assert.equal(c.status, 201)
  const b = db.state.pub.get(c.json.id).body; assert.ok(!b.includes('<table') && !b.includes('<h1') && !b.includes('<script'))
})
test('imagem no HTML avançado só vale se for upload do sistema registrado (externa e não registrada são recusadas)', async () => {
  const ext = await call(content.docCreate, { body: docIn({ editor: 'html', body: '<p>a</p><img src="https://evil.test/x.png">' }) }); assert.equal(ext.status, 201); assert.ok(!db.state.doc.get(ext.json.id).body.includes('img'))
  const fake = `https://res.cloudinary.com/testcloud/image/upload/v1/system-atlas/${'a'.repeat(32)}.png`
  const bad = await call(content.docCreate, { body: docIn({ editor: 'html', body: `<p>a</p><img src="${fake}">` }) }); assert.ok(bad.err && bad.err.status === 400, 'imagem com formato válido mas não enviada por este sistema deve ser recusada')
})
test('pré-visualização: devolve o HTML sanitizado do modo pedido e não grava nada', async () => {
  const h = await call(content.contentPreview, { body: { html: RICH, editor: 'html' } }); assert.ok(h.json.html.includes('<table>') && !h.json.html.includes('<script') && !h.json.html.includes('onclick'))
  const v = await call(content.contentPreview, { body: { html: RICH, editor: 'visual' } }); assert.ok(!v.json.html.includes('<table'))
  const d = await call(content.contentPreview, { body: { html: RICH } }); assert.equal(d.json.html, v.json.html, 'sem editor => visual')
  assert.equal(db.state.doc.size + db.state.scr.size + db.state.pub.size, 0)
})
test('pré-visualização: igual ao que é gravado (o que se vê é o que será salvo) e rejeita entrada inválida/grande', async () => {
  const p = await call(content.contentPreview, { body: { html: RICH, editor: 'html' } }); const c = await call(content.docCreate, { body: docIn({ editor: 'html' }) }); assert.equal(p.json.html, db.state.doc.get(c.json.id).body)
  for (const body of [{}, { html: 1 }, { html: 'x'.repeat(200001), editor: 'html' }, { html: 'x', editor: 'zzz' }]) assert.ok((await call(content.contentPreview, { body })).err, JSON.stringify(body).slice(0, 40))
})
