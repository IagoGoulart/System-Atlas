import assert from 'node:assert/strict'; import test from 'node:test'
import { MAX_ATTEMPTS, canRestartRegistration as can, restartDeniedMessage as msg } from '../src/utils/registration.js'

const base = { status: 'pendente', verified: false, live: true, stale: false, owner: false }
test('cadastro em andamento com código vivo e senha desconhecida: continua bloqueado (impede sequestro/spam do nick)', () => assert.equal(can(base), false))
test('código expirou ou gastou as tentativas: pode recomeçar na hora (antes ficava preso até 30 min)', () => assert.equal(can({ ...base, live: false }), true))
test('quem sabe a senha criada recomeça sem esperar, mesmo com o código ainda vivo', () => assert.equal(can({ ...base, owner: true }), true))
test('cadastro parado há 30 min (regra antiga) continua podendo recomeçar', () => assert.equal(can({ ...base, stale: true }), true))
test('cadastro JÁ verificado (aguardando aprovação) nunca é reiniciado, nem com a senha certa', () => { for (const x of [{ live: false }, { owner: true }, { stale: true }]) assert.equal(can({ ...base, verified: true, ...x }), false) })
test('recusado: só depois de 7 dias (stale); senha e código não contam', () => { assert.equal(can({ ...base, status: 'recusado', live: false, owner: true }), false); assert.equal(can({ ...base, status: 'recusado', stale: true }), true) })
test('outros status (ativo, suspenso, desligado, bloqueado) nunca reiniciam', () => { for (const status of ['ativo', 'suspenso', 'desligado', 'bloqueado']) assert.equal(can({ ...base, status, live: false, owner: true, stale: true }), false, status) })
test('mensagens de recusa distinguem "aguardando aprovação" de "em andamento"', () => { assert.match(msg({ status: 'pendente', verified: true }), /aguardando aprovação/); assert.match(msg({ status: 'pendente', verified: false }), /mesma senha/); assert.equal(msg({ status: 'ativo', verified: true }), 'Já existe um cadastro para este nickname.') })
test('limite de tentativas continua 5', () => assert.equal(MAX_ATTEMPTS, 5))

import { mottoHasCode } from '../src/utils/registration.js'
import nodeTest from 'node:test'; import nodeAssert from 'node:assert/strict'
nodeTest('código digitado à mão: sem hífen, travessão, espaços ou minúsculas é aceito; letra errada não', () => {
  for (const m of ['ATLAS9RBVCTBE', 'atlas – 9rbv ctbe', 'Atlas—9RBVCTBE']) nodeAssert.ok(mottoHasCode(m, 'ATLAS-9RBVCTBE'), m)
  nodeAssert.ok(!mottoHasCode('ATLAS-9RBVCTBF', 'ATLAS-9RBVCTBE'))
})
