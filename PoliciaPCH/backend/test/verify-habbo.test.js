import './helpers/env.js'
import assert from 'node:assert/strict'; import test, { beforeEach } from 'node:test'
console.warn = () => {}
const { pool } = await import('../src/config/database.js'); const { verify } = await import('../src/controllers/auth.controller.js')
const CODE = 'ATLAS-9RBVCTBE'
let db, motto, habboDown, habboId, failUserUpdate
beforeEach(() => {
  db = { code: { id: 1, code: CODE, attempts: 0, used: false, expired: false }, verified: false }; motto = CODE; habboDown = false; habboId = 'hhbr-1'; failUserUpdate = false
  let snap
  const query = async (text, p = []) => {
    const s = text.replace(/\s+/g, ' ').trim(); const rows = x => ({ rows: x, rowCount: x.length })
    if (s === 'begin') { snap = structuredClone(db); return rows([]) }
    if (s === 'commit') return rows([])
    if (s === 'rollback') { db = snap; return rows([]) }
    if (s.startsWith('select id,habbo_unique_id,token_version from users')) return rows([{ id: 15, habbo_unique_id: 'hhbr-1', token_version: 0 }])
    if (s.startsWith('select id,code,attempts from verification_codes')) return rows(db.code.used || db.code.expired ? [] : [{ ...db.code }])
    if (s.startsWith('update verification_codes set attempts=attempts+1')) { if (db.code.attempts >= 5) return rows([]); db.code.attempts++; return rows([{ attempts: db.code.attempts }]) }
    if (s.startsWith('update verification_codes set attempts=greatest')) { db.code.attempts--; return rows([]) }
    if (s.startsWith('update verification_codes set used_at')) { if (db.code.used) return rows([]); db.code.used = true; return rows([{}]) }
    if (s.startsWith('update users set habbo_verified_at')) { if (failUserUpdate) throw new Error('falha simulada'); db.verified = true; return rows([{}]) }
    if (s.startsWith('select 1 from users where id=$1')) return rows(db.verified ? [{}] : [])
    throw new Error('SQL não previsto: ' + s)
  }
  pool.query = query; pool.connect = async () => ({ query, release() {} })
  globalThis.fetch = async () => habboDown ? { ok: false } : { ok: true, json: async () => ({ uniqueId: habboId, name: '12345terrycrews', motto }) }
})
const run = async () => { let out = null; const err = await new Promise(done => verify({ body: { nick: '12345terrycrews', purpose: 'cadastro' } }, { json: j => { out = j; done(null) } }, done)); return { out, err } }
test('código correto: marca used_at e habbo_verified_at', async () => { const r = await run(); assert.equal(r.err, null); assert.ok(db.code.used && db.verified) })
test('minúsculas e espaços na missão são aceitos', async () => { motto = ' Atlas - 9rbvctbe '; assert.equal((await run()).err, null); assert.ok(db.verified) })
test('código ausente: rejeita, mostra a missão lida e não verifica', async () => { motto = 'missão antiga'; const r = await run(); assert.equal(r.err.status, 400); assert.match(r.err.message, /missão antiga/); assert.match(r.err.message, /restantes: 4/); assert.ok(!db.code.used && !db.verified); assert.equal(db.code.attempts, 1) })
test('outra conta do Habbo: rejeita', async () => { habboId = 'hhbr-2'; assert.equal((await run()).err.status, 400); assert.ok(!db.verified) })
test('código expirado: rejeita', async () => { db.code.expired = true; assert.equal((await run()).err.status, 400); assert.ok(!db.verified) })
test('limite de tentativas: 429', async () => { db.code.attempts = 5; assert.equal((await run()).err.status, 429); assert.ok(!db.verified) })
test('Habbo fora do ar: 503 e não gasta tentativa', async () => { habboDown = true; assert.equal((await run()).err.status, 503); assert.equal(db.code.attempts, 0) })
test('falha ao gravar o usuário: código NÃO fica consumido (rollback)', async () => { failUserUpdate = true; assert.ok((await run()).err); assert.ok(!db.code.used && !db.verified) })
test('segundo clique após verificar (resposta perdida no celular): continua ok', async () => { await run(); const r = await run(); assert.equal(r.err, null); assert.equal(r.out.ok, true) })
