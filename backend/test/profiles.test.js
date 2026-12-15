import './helpers/env.js'
import assert from 'node:assert/strict'; import test, { beforeEach } from 'node:test'; import bcrypt from 'bcryptjs'
console.info = () => {}; console.warn = () => {}; console.error = () => {}
process.env.HABBO_API_BASE ??= 'https://habbo.test/api'
const { pool } = await import('../src/config/database.js'); const { createProfilesDb } = await import('./helpers/fake-profiles-db.js')
const ops = await import('../src/controllers/operations.controller.js'); const auth = await import('../src/controllers/auth.controller.js'); const reqs = await import('../src/controllers/requests.controller.js')
let db, habbo
const HABBO = { Fulano: { uniqueId: 'hh-fulano', name: 'Fulano' }, Ciclano: { uniqueId: 'hh-ciclano', name: 'Ciclano' }, Beltrano: { uniqueId: 'hh-beltrano', name: 'Beltrano' } }
beforeEach(() => { db = createProfilesDb(); pool.query = db.query; pool.connect = db.connect; habbo = { ...HABBO, _motto: {} }
  globalThis.fetch = async url => { const n = new URL(url).searchParams.get('name'); const h = habbo[n]; return h ? { ok: true, json: async () => ({ uniqueId: h.uniqueId, name: h.name, motto: habbo._motto[n] || '', online: false }) } : { ok: false, json: async () => ({}) } } })
const actor = { id: 100, nick: 'Chefe', permissions: ['hr.operations', 'hr.dismiss'], isSuper: false, rank_order: 4 }
const call = async (h, { body, params = {}, user = actor } = {}) => { const out = { status: 200, json: null, err: null }; const res = { status(c) { out.status = c; return this }, json(j) { out.json = j; return this }, cookie() {}, clearCookie() {} }
  await h({ body, params, query: {}, user, clientIp: '203.0.113.5', get: () => '' }, res, e => { out.err = e }); return out }
const op = (kind, body, user) => call(ops.create, { params: { kind }, body, user })
const profiles = () => db.state.users

test('advertência a quem não tem perfil cria o perfil sem conta (pelo ID do Habbo) e registra a ocorrência', async () => {
  const r = await op('advertencias', { nick: 'Fulano', type: 'Verbal', comment: 'Conduta inadequada' }); assert.equal(r.status, 201, r.err?.message)
  assert.equal(profiles().length, 1); const u = profiles()[0]; assert.deepEqual([u.nick, u.habbo_unique_id, u.status, u.password_hash, u.rank_id], ['Fulano', 'hh-fulano', 'sem_conta', null, null]); assert.ok(u.auto_created_at)
  const o = db.state.ops[0]; assert.equal(o.target_user_id, u.id); assert.equal(o.target_habbo_id, 'hh-fulano'); assert.equal(o.target_rank_label, 'Civil'); assert.equal(db.state.notifications.length, 0) // sem conta: ninguém para notificar
})
test('várias ocorrências para a mesma pessoa NÃO duplicam o perfil (nem se o nick vier em outra caixa)', async () => {
  await op('advertencias', { nick: 'Fulano', type: 'Verbal', comment: 'Primeira' }); await op('advertencias', { nick: 'fulano', type: 'Escrita', comment: 'Segunda' }); await op('promocoes', { nick: 'FULANO', rank: 'Cabo', comment: 'Mérito' })
  assert.equal(profiles().length, 1); assert.equal(db.state.ops.length, 3); assert.ok(db.state.ops.every(o => o.target_user_id === profiles()[0].id))
})
test('requisições simultâneas: se outra criou o perfil entre a leitura e o insert, usa o que já existe', async () => {
  db.state.beforeInsertUser = () => { db.addUser({ nick: 'Fulano', habbo_unique_id: 'hh-fulano', status: 'sem_conta', auto_created_at: new Date() }); db.state.beforeInsertUser = null }
  const r = await op('advertencias', { nick: 'Fulano', type: 'Verbal', comment: 'Corrida' }); assert.equal(r.status, 201, r.err?.message); assert.equal(profiles().length, 1); assert.equal(db.state.ops[0].target_user_id, profiles()[0].id)
})
test('quem mudou de nick no Habbo é reconhecido pelo ID (o perfil antigo é reaproveitado, não duplicado)', async () => {
  db.addUser({ nick: 'FulanoAntigo', habbo_unique_id: 'hh-fulano', status: 'sem_conta', auto_created_at: new Date() }); const r = await op('advertencias', { nick: 'Fulano', type: 'Verbal', comment: 'Novo nick' })
  assert.equal(r.status, 201, r.err?.message); assert.equal(profiles().length, 1)
})
test('nickname que não existe no Habbo: 404 e nenhum perfil criado', async () => { const r = await op('advertencias', { nick: 'Inexistente', type: 'Verbal', comment: 'x x x' }); assert.equal(r.err.status, 404); assert.equal(profiles().length, 0); assert.equal(db.state.ops.length, 0) })
test('promoção define a patente do perfil sem conta (de Civil); respeita o teto da patente de quem promove', async () => {
  const r = await op('promocoes', { nick: 'Fulano', rank: 'Cabo', comment: 'Mérito' }); assert.equal(r.status, 201, r.err?.message); assert.equal(profiles()[0].rank_id, 2); assert.equal(db.state.ops[0].detail, 'Civil → Cabo'); assert.equal(db.state.ops[0].to_rank_id, 2); assert.equal(db.state.ops[0].from_rank_id, null)
  const up = await op('promocoes', { nick: 'Fulano', rank: 'Sargento', comment: 'De novo' }); assert.equal(up.status, 201); assert.equal(db.state.ops[1].detail, 'Cabo → Sargento')
})
test('promoção que falha DESFAZ a criação do perfil (transação)', async () => {
  const r = await op('promocoes', { nick: 'Ciclano', rank: 'Capitão', comment: 'Patente igual à minha' }); assert.equal(r.err.status, 403); assert.equal(profiles().length, 0); assert.equal(db.state.ops.length, 0)
})
test('rebaixamento NÃO cria perfil; perfil sem patente não pode ser rebaixado', async () => {
  assert.equal((await op('rebaixamentos', { nick: 'Fulano', rank: 'Soldado', comment: 'Motivo' })).err.status, 404); assert.equal(profiles().length, 0)
  db.addUser({ nick: 'Fulano', habbo_unique_id: 'hh-fulano', status: 'sem_conta' }); assert.equal((await op('rebaixamentos', { nick: 'Fulano', rank: 'Soldado', comment: 'Motivo' })).err.status, 409)
})
test('quem não é de patente superior continua barrado em militar com patente (regra existente preservada)', async () => {
  db.addUser({ nick: 'Fulano', habbo_unique_id: 'hh-fulano', status: 'sem_conta', rank_id: 3 }); const baixo = { ...actor, rank_order: 2 }; assert.equal((await op('advertencias', { nick: 'Fulano', type: 'Verbal', comment: 'x x x' }, baixo)).err.status, 403)
  const civil = await op('advertencias', { nick: 'Ciclano', type: 'Verbal', comment: 'x x x' }, baixo); assert.equal(civil.status, 201) // civil: qualquer patente superior pode agir
})
test('lista negra em quem não tem perfil: cria perfil bloqueado + lista negra; anular volta para "sem conta" (nunca "ativo")', async () => {
  const r = await op('lista-negra', { nick: 'Ciclano', comment: 'Motivo grave' }); assert.equal(r.status, 201, r.err?.message); const u = profiles()[0]; assert.deepEqual([u.status, u.password_hash], ['bloqueado', null]); assert.equal(db.state.blacklist[0].habbo_unique_id, 'hh-ciclano')
  const sup = { id: 1, nick: 'Admin', isSuper: true, permissions: [], rank_order: null }; const a = await call(ops.annul, { params: { id: String(db.state.ops[0].id) }, body: { reason: 'Engano' }, user: sup }); assert.equal(a.status, 200, a.err?.message); assert.equal(u.status, 'sem_conta'); assert.equal(db.state.blacklist[0].active, false)
})
test('lista negra com API do Habbo fora do ar mantém o comportamento antigo (sem perfil)', async () => { habbo = {}; const r = await op('lista-negra', { nick: 'Ciclano', comment: 'Motivo grave' }); assert.equal(r.status, 201, r.err?.message); assert.equal(profiles().length, 0); assert.equal(db.state.blacklist.length, 1) })

// ---- cadastro: a conta é vinculada ao perfil que já existe
const CODE = () => db.state.codes.at(-1).code
async function cadastro(nick, password = 'senhaboa123') {
  const reg = await call(auth.register, { body: { nick, password } }); assert.equal(reg.status, 201, reg.err?.message); habbo._motto[nick] = `oi ${reg.json.code}`
  const ver = await call(auth.verify, { body: { nick, purpose: 'cadastro' } }); assert.equal(ver.status, 200, ver.err?.message)
}
test('cadastro vincula a conta ao perfil existente (mesmo id), preserva o histórico e a patente, e só vira ativo após aprovação', async () => {
  await op('promocoes', { nick: 'Fulano', rank: 'Cabo', comment: 'Mérito' }); await op('advertencias', { nick: 'Fulano', type: 'Verbal', comment: 'Aviso' }); const id = profiles()[0].id
  const reg = await call(auth.register, { body: { nick: 'Fulano', password: 'senhaboa123' } }); assert.equal(reg.status, 201, reg.err?.message); assert.equal(profiles().length, 1); assert.equal(profiles()[0].id, id)
  assert.equal(profiles()[0].status, 'sem_conta') // ainda não provou ser dono da conta do Habbo
  assert.equal((await call(auth.login, { body: { nick: 'Fulano', password: 'senhaboa123' } })).err.status, 401) // nem com a senha certa
  habbo._motto.Fulano = `missão ${CODE()}`; assert.equal((await call(auth.verify, { body: { nick: 'Fulano', purpose: 'cadastro' } })).status, 200); assert.equal(profiles()[0].status, 'pendente')
  assert.equal((await call(auth.login, { body: { nick: 'Fulano', password: 'senhaboa123' } })).err.status, 403) // pendente: aguardando aprovação
  const ok = await call(reqs.decide, { params: { ref: `u:${id}` }, body: { approve: true }, user: { id: 1, nick: 'Admin', isSuper: true, permissions: [] } }); assert.equal(ok.status, 200, ok.err?.message)
  const u = profiles()[0]; assert.deepEqual([profiles().length, u.id, u.status, u.rank_id], [1, id, 'ativo', 2]); assert.ok(u.joined_at); assert.ok(await bcrypt.compare('senhaboa123', u.password_hash))
  assert.equal(db.state.ops.filter(o => o.target_user_id === id).length, 2) // histórico preservado
})
test('quem nunca teve perfil se cadastra normalmente; sem perfil prévio entra com a patente inicial', async () => {
  await cadastro('Beltrano'); const u = profiles()[0]; assert.equal(u.status, 'pendente'); await call(reqs.decide, { params: { ref: `u:${u.id}` }, body: { approve: true }, user: { id: 1, nick: 'Admin', isSuper: true, permissions: [] } }); assert.equal(u.rank_id, 1)
})
test('conflito de identidade: nick do perfil de OUTRA pessoa não pode ser tomado por cadastro', async () => {
  db.addUser({ nick: 'Fulano', habbo_unique_id: 'hh-outro', status: 'sem_conta' }); const r = await call(auth.register, { body: { nick: 'Fulano', password: 'senhaboa123' } }); assert.equal(r.err.status, 409); assert.equal(db.state.users[0].password_hash, null)
})
test('quem está na lista negra não se cadastra, mesmo com perfil', async () => { await op('lista-negra', { nick: 'Ciclano', comment: 'Motivo grave' }); const r = await call(auth.register, { body: { nick: 'Ciclano', password: 'senhaboa123' } }); assert.equal(r.err.status, 403) })
test('cadastro recusado em perfil com histórico volta a "sem conta" (continua na lista), apaga a senha e espera 7 dias', async () => {
  await op('advertencias', { nick: 'Fulano', type: 'Verbal', comment: 'Aviso' }); await cadastro('Fulano'); const u = profiles()[0]
  const no = await call(reqs.decide, { params: { ref: `u:${u.id}` }, body: { approve: false }, user: { id: 1, nick: 'Admin', isSuper: true, permissions: [] } }); assert.equal(no.status, 200, no.err?.message)
  assert.deepEqual([u.status, u.password_hash, u.habbo_verified_at], ['sem_conta', null, null]); assert.equal(db.state.ops.length, 1)
  assert.equal((await call(auth.register, { body: { nick: 'Fulano', password: 'senhaboa123' } })).err.status, 409) // dentro dos 7 dias
  profiles()[0].status_changed_at = new Date(Date.now() - 8 * 86400e3); const again = await call(auth.register, { body: { nick: 'Fulano', password: 'senhaboa123' } }); assert.equal(again.status, 201, again.err?.message)
})
test('cadastro recusado de quem nunca teve perfil continua como "recusado" (comportamento antigo)', async () => { await cadastro('Beltrano'); const u = profiles()[0]; await call(reqs.decide, { params: { ref: `u:${u.id}` }, body: { approve: false }, user: { id: 1, nick: 'Admin', isSuper: true, permissions: [] } }); assert.equal(u.status, 'recusado') })
