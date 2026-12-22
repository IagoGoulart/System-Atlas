import './helpers/env.js'
import assert from 'node:assert/strict'; import test from 'node:test'
const { pool } = await import('../src/config/database.js'); const { register } = await import('../src/controllers/auth.controller.js')
for (const status of ['pendente', 'recusado']) test(`refazer o cadastro (${status}) atualiza o nick que mudou no Habbo`, async () => {
  const user = { id: 15, nick: 'NickAntigo', status, password_hash: 'x', verified: false, live: false, stale: false }
  const query = async (text, p = []) => {
    const s = text.replace(/\s+/g, ' ').trim()
    if (s.startsWith('select u.id,u.status')) return { rows: [{ ...user }] }
    if (s.startsWith('update users set password_hash=$1') && s.includes('nick=$2')) user.nick = p[1]
    return { rows: [], rowCount: 0 }
  }
  pool.query = query; pool.connect = async () => ({ query, release() {} })
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ uniqueId: 'hhbr-1', name: 'NickNovo', motto: '' }) })
  const out = await new Promise((ok, fail) => register({ body: { nick: 'NickNovo', password: 'Senha1234' } }, { status() { return this }, json: ok }, fail))
  assert.equal(out.nick, 'NickNovo'); assert.equal(user.nick, 'NickNovo') // o verificar procura o perfil por este nick
})
