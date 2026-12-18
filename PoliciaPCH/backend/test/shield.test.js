import './helpers/env.js'
import assert from 'node:assert/strict'; import test from 'node:test'
import { createShield, BAD_PATH, BAD_QS, BAD_EXT } from '../src/middlewares/shield.js'

const silent = { warn() {} }
let n = 0; const fresh = () => `198.51.${(n++ >> 8) & 255}.${n & 255}` // um IP novo por tentativa: o Shield bane IPs reincidentes (testado mais abaixo)
function call(sh, { method = 'GET', url = '/api/x', ua = 'Mozilla/5.0', ip = '198.51.100.20', headers = {} } = {}) {
  const h = { 'user-agent': ua, ...headers }; const req = { method, originalUrl: url, clientIp: ip, get: n => h[n.toLowerCase()], is: t => (h['content-type'] || '').includes(t.split('/')[1]) }
  const out = { status: null, next: false, headers: {} }; const res = { status(c) { out.status = c; return this }, json() { return this }, set(k, v) { out.headers[k] = v } }
  sh.shield(req, res, () => { out.next = true }); return out
}
test('sintaxe e regras carregam (BAD_PATH, BAD_QS e BAD_EXT são RegExp)', () => { for (const r of [BAD_PATH, BAD_QS, BAD_EXT]) assert.ok(r instanceof RegExp) })
test('BAD_PATH é aplicado: caminhos de varredura recebem 404 em modo on', () => {
  const sh = createShield({ mode: 'on', logger: silent })
  for (const url of ['/api/%2e%2e/%2e%2e/etc/passwd', '/.env', '/.git/config', '/wp-login.php', '/phpmyadmin/', '/api/..%00/x', '/xmlrpc.php', '/shell.php', '/backup.sql', '/node_modules/x']) assert.equal(call(sh, { url, ip: fresh() }).status, 404, url)
})
test('BAD_QS é aplicado: injeções na query recebem 404', () => {
  const sh = createShield({ mode: 'on', logger: silent })
  for (const q of ['?q=1%20UNION%20SELECT%20password', '?q=%3Cscript%3Ealert(1)', '?q=1+or+1=1', '?q=sleep(5)', '?q=%24%7Bjndi:ldap://x%7D', '?q=information_schema']) assert.equal(call(sh, { url: '/api/users' + q, ip: fresh() }).status, 404, q)
})
test('sem falsos positivos em uso legítimo (nicks, buscas, rotas reais)', () => {
  const sh = createShield({ mode: 'on', logger: silent })
  for (const url of ['/api/users/Fulano', '/api/users/jo%C3%A3o', '/api/users/fulano.sh', '/api/users/a.php', '/api/users?q=Maria&sort=rank&page=2', '/api/publications?page=2&pageSize=3', '/api/documents?q=conduta&category=Conduta', '/api/members?q=or%20so', '/api/finance/expenses/export', '/api/auth/login', '/uploads/0123456789abcdef0123456789abcdef.png', '/api/users?q=shell', '/api/health'])
    assert.equal(call(sh, { url }).next, true, url)
})
test('extensões de script só são barradas fora de /api', () => {
  const sh = createShield({ mode: 'on', logger: silent }); assert.equal(call(sh, { url: '/uploads/x.php', ip: fresh() }).status, 404); assert.equal(call(sh, { url: '/api/users/x.php', ip: fresh() }).next, true)
})
test('ferramentas de varredura (User-Agent) são bloqueadas; navegador normal não', () => {
  const sh = createShield({ mode: 'on', logger: silent }); assert.equal(call(sh, { ua: 'sqlmap/1.7', ip: fresh() }).status, 403); assert.equal(call(sh, { ua: 'Mozilla/5.0 (Windows NT 10.0) Chrome/126 Safari/537.36', ip: fresh() }).next, true)
})
test('banimento: 2 varreduras (peso 10) bloqueiam o IP por 30 min; outro IP não é afetado; expira', () => {
  let t = 1_000_000; const sh = createShield({ mode: 'on', now: () => t, logger: silent })
  call(sh, { url: '/wp-login.php' }); call(sh, { url: '/.env' }); assert.equal(call(sh, { url: '/api/users' }).status, 429)
  assert.equal(call(sh, { url: '/api/users', ip: '198.51.100.99' }).next, true)
  t += 31 * 60e3; assert.equal(call(sh, { url: '/api/users' }).next, true)
})
test('IP interno (provável proxy) nunca é banido; requisição sem IP verificado só recebe as regras de caminho', () => {
  const sh = createShield({ mode: 'on', logger: silent }); for (let i = 0; i < 5; i++) call(sh, { url: '/.env', ip: '10.0.0.5' }); assert.equal(call(sh, { url: '/api/users', ip: '10.0.0.5' }).next, true)
  for (let i = 0; i < 5; i++) call(sh, { url: '/.env', ip: null }); assert.equal(call(sh, { url: '/uploads/x.png', ip: null }).next, true)
})
test('modo log só registra; modo off desliga', () => {
  assert.equal(call(createShield({ mode: 'log', logger: silent }), { url: '/wp-login.php' }).next, true); assert.equal(call(createShield({ mode: 'off', logger: silent }), { url: '/wp-login.php', ua: 'sqlmap' }).next, true)
})
test('métodos TRACE/CONNECT, URL longa, query malformada e tipo de conteúdo inválido', () => {
  const sh = createShield({ mode: 'on', logger: silent }); assert.equal(call(sh, { method: 'TRACE' }).status, 405); assert.equal(call(sh, { url: '/api/' + 'a'.repeat(2100) }).status, 414); assert.equal(call(sh, { url: '/api/x?q=%E0%A4%A' }).status, 400)
  assert.equal(call(sh, { method: 'POST', headers: { 'content-length': '5', 'content-type': 'text/plain' } }).status, 415); assert.equal(call(sh, { method: 'POST', headers: { 'content-length': '5', 'content-type': 'application/json' } }).next, true)
})
