import { useEnv, SECRET, FRONTEND } from './helpers/env.js'
import assert from 'node:assert/strict'; import test, { before, after } from 'node:test'; import fs from 'node:fs'; import jwt from 'jsonwebtoken'
console.info = () => {}; console.warn = () => {}; console.error = () => {} // silencia os logs JSON do app durante os testes
const { createApp } = await import('../src/app.js'); const { default: routes } = await import('../src/routes/index.js'); const { RATE } = await import('../src/middlewares/security.js')
const { signedRequest, request, signedHeaders, startApp } = await import('./helpers/http.js')
const HEX = '0123456789abcdef0123456789abcdef'; let app, n = 0; const ip = () => `203.0.${(++n >> 8) & 255}.${n & 255}` // IP novo por teste: cada IP tem os próprios contadores
before(async () => { fs.mkdirSync('test/.tmp-uploads', { recursive: true }); fs.writeFileSync(`test/.tmp-uploads/${HEX}.png`, Buffer.from('89504e470d0a1a0a', 'hex')); app = await startApp(createApp) })
after(async () => { await app.close(); fs.rmSync('test/.tmp-uploads', { recursive: true, force: true }) })

test('TODAS as rotas carregam e o roteador expõe as rotas esperadas (inclui loginLimiter e uploadLimiter)', () => {
  const found = routes.stack.filter(l => l.route).map(l => `${Object.keys(l.route.methods)[0].toUpperCase()} ${l.route.path}`)
  assert.ok(found.length > 90, `rotas: ${found.length}`); for (const r of ['POST /auth/login', 'POST /uploads', 'POST /settings/profile-banners', 'GET /auth/me']) assert.ok(found.includes(r), r)
})
test('health check responde sem assinatura (exceção explícita) e traz cabeçalhos de segurança', async () => {
  const r = await request(app.base, { path: '/api/health', headers: { origin: FRONTEND } }); assert.equal(r.status, 200); assert.deepEqual(r.json, { ok: true })
  assert.ok(r.headers['strict-transport-security']); assert.equal(r.headers['x-content-type-options'], 'nosniff'); assert.equal(r.headers['x-powered-by'], undefined); assert.equal(r.headers['cache-control'], 'no-store')
  assert.equal(r.headers['access-control-allow-origin'], FRONTEND); assert.equal(r.headers['access-control-allow-credentials'], 'true')
})
test('CORS: nunca libera a origem de um site externo', async () => { const r = await request(app.base, { path: '/api/health', headers: { origin: 'https://evil.test' } }); assert.notEqual(r.headers['access-control-allow-origin'], 'https://evil.test') })

test('HMAC válido é aceito (chega à autenticação: 401 sem cookie, não 403)', async () => { assert.equal((await signedRequest(app.base, { path: '/api/auth/me', ip: ip() })).status, 401) })
test('HMAC inválido, ausente, expirado, futuro ou de outro caminho/método => 403', async () => {
  const p = '/api/auth/me'; const now = Math.floor(Date.now() / 1000)
  assert.equal((await request(app.base, { path: p })).status, 403)
  assert.equal((await signedRequest(app.base, { path: p, ip: ip(), secret: 'cd'.repeat(32) })).status, 403)
  assert.equal((await signedRequest(app.base, { path: p, ip: ip(), ts: now - 3600 })).status, 403)
  assert.equal((await signedRequest(app.base, { path: p, ip: ip(), ts: now + 3600 })).status, 403)
  assert.equal((await request(app.base, { path: p + '?x=1', headers: signedHeaders({ path: p, ip: ip() }) })).status, 403) // assinou um caminho e enviou outro (query diferente)
  assert.equal((await request(app.base, { method: 'POST', path: p, headers: { origin: FRONTEND, ...signedHeaders({ method: 'GET', path: p, ip: ip() }) } })).status, 403) // método diferente
})
test('falsificação de IP: cabeçalhos do navegador sem assinatura são rejeitados; com assinatura, o IP assinado prevalece', async () => {
  for (const h of [{ 'x-forwarded-for': '1.2.3.4' }, { 'x-real-ip': '1.2.3.4' }, { 'x-atlas-client-ip': '1.2.3.4' }, { 'cf-connecting-ip': '1.2.3.4' }]) assert.equal((await request(app.base, { path: '/api/settings/public', headers: h })).status, 403)
  const forged = { 'x-atlas-client-ip': '1.2.3.4', 'x-atlas-timestamp': String(Math.floor(Date.now() / 1000)), 'x-atlas-signature': 'a'.repeat(64) }; assert.equal((await request(app.base, { path: '/api/settings/public', headers: forged })).status, 403)
})
test('IP vindo do proxy é o que vale para o rate limiter: rodar X-Forwarded-For não escapa do limite de login', async () => {
  const a = ip(); const hit = (i, who = a) => signedRequest(app.base, { method: 'POST', path: '/api/auth/login', ip: who, body: {}, headers: { 'x-forwarded-for': `9.9.9.${i}` } })
  for (let i = 0; i < RATE.loginFailuresPerWindow; i++) assert.equal((await hit(i)).status, 400) // corpo inválido: falha antes de tocar no banco
  const blocked = await hit(99); assert.equal(blocked.status, 429); assert.equal(blocked.json.message.includes('Muitas requisições'), true)
  assert.equal((await hit(1, ip())).status, 400) // outro IP segue livre
})
test('limite GERAL: 1000 requisições por IP em 15 min, depois 429 (e outro IP não é afetado)', async () => {
  const a = ip(); for (let i = 0; i < RATE.globalPerWindow; i++) { const r = await signedRequest(app.base, { path: '/api/auth/me', ip: a }); if (r.status !== 401) assert.fail(`req ${i}: ${r.status}`) }
  assert.equal((await signedRequest(app.base, { path: '/api/auth/me', ip: a })).status, 429); assert.equal((await signedRequest(app.base, { path: '/api/auth/me', ip: ip() })).status, 401)
})
test('Shield integrado: varredura vinda de um IP verificado leva a bloqueio de 30 min só para aquele IP', async () => {
  const a = ip()
  assert.equal((await signedRequest(app.base, { path: '/api/wp-login.php', ip: a })).status, 404); assert.equal((await signedRequest(app.base, { path: '/api/.env', ip: a })).status, 404)
  assert.equal((await signedRequest(app.base, { path: '/api/auth/me', ip: a })).status, 429); assert.equal((await signedRequest(app.base, { path: '/api/auth/me', ip: ip() })).status, 401)
  assert.equal((await signedRequest(app.base, { path: '/api/auth/me', ip: ip(), headers: { 'user-agent': 'sqlmap/1.7' } })).status, 403)
})
test('travessia de diretório em /uploads é barrada', async () => { for (const p of ['/uploads/%2e%2e/%2e%2e/etc/passwd', '/uploads/..%2f..%2fpackage.json', '/uploads/.env']) assert.notEqual((await request(app.base, { path: p })).status, 200, p) })
test('imagens LEGADAS em /uploads continuam servidas (nosniff + CSP); 404 de imagem ausente não gera banimento nem consome o limite de ninguém', async () => {
  const ok = await request(app.base, { path: `/uploads/${HEX}.png` }); assert.equal(ok.status, 200); assert.equal(ok.headers['x-content-type-options'], 'nosniff'); assert.match(ok.headers['content-security-policy'], /default-src 'none'/)
  for (let i = 0; i < 60; i++) assert.equal((await request(app.base, { path: `/uploads/${'b'.repeat(31)}${i % 10}.png` })).status, 404)
  assert.equal((await request(app.base, { path: `/uploads/${HEX}.png` })).status, 200)
})

const PUBLIC = new Set(['POST /auth/register', 'POST /auth/verify-habbo', 'POST /auth/login', 'POST /auth/forgot', 'POST /auth/reset', 'POST /auth/logout', 'GET /settings/public'])
test('TODA rota protegida exige login: sem cookie => 401 (sem consultar o banco)', async () => {
  const list = routes.stack.filter(l => l.route).flatMap(l => Object.keys(l.route.methods).map(m => [m.toUpperCase(), l.route.path])).filter(([m, p]) => !PUBLIC.has(`${m} ${p}`)); assert.ok(list.length > 80)
  for (const [m, p] of list) { const path = '/api' + p.replace(/:\w+/g, '1'); const r = await signedRequest(app.base, { method: m, path, ip: ip(), body: ['GET', 'HEAD'].includes(m) ? undefined : {} }); assert.equal(r.status, 401, `${m} ${path} => ${r.status}`) }
})
test('sessão inválida: cookie com assinatura errada, alg none, expirado, de recuperação de senha ou lixo => 401', async () => {
  const name = '__Host-atlas_token'; const sec = process.env.JWT_SECRET; const tokens = [jwt.sign({ sub: 1, tv: 0 }, 'x'.repeat(48)), jwt.sign({ sub: 1, tv: 0 }, sec, { expiresIn: -10 }), jwt.sign({ sub: 1, tv: 0, purpose: 'reset' }, sec), 'lixo', '',
    `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from('{"sub":1,"tv":0}').toString('base64url')}.`]
  for (const t of tokens) assert.equal((await signedRequest(app.base, { path: '/api/auth/me', ip: ip(), headers: { cookie: `${name}=${t}` } })).status, 401)
  assert.equal((await signedRequest(app.base, { path: '/api/auth/me', ip: ip(), headers: { cookie: `atlas_token=${jwt.sign({ sub: 1, tv: 0 }, sec)}` } })).status, 401) // cookie com o nome de desenvolvimento não vale em produção
})
test('CSRF/origem: POST com Origin errado ou ausente => 403; Origin correto passa; GET não exige Origin', async () => {
  const p = '/api/auth/logout'; const bad = await signedRequest(app.base, { method: 'POST', path: p, ip: ip(), origin: 'https://evil.test' }); assert.equal(bad.status, 403); assert.equal(bad.json.message, 'Origem não permitida.')
  assert.equal((await request(app.base, { method: 'POST', path: p, headers: signedHeaders({ method: 'POST', path: p, ip: ip() }) })).status, 403)
  assert.equal((await request(app.base, { method: 'POST', path: p, headers: { origin: 'null', ...signedHeaders({ method: 'POST', path: p, ip: ip() }) } })).status, 403)
  assert.equal((await request(app.base, { method: 'POST', path: p, headers: { origin: FRONTEND + '.evil.test', ...signedHeaders({ method: 'POST', path: p, ip: ip() }) } })).status, 403)
  assert.equal((await signedRequest(app.base, { method: 'POST', path: p, ip: ip() })).status, 200)
})
test('logout limpa o cookie com os atributos de segurança: __Host-, HttpOnly, Secure, SameSite=Strict, Path=/ e sem Domain', async () => {
  const r = await signedRequest(app.base, { method: 'POST', path: '/api/auth/logout', ip: ip() }); const c = [].concat(r.headers['set-cookie'] || []).join('\n')
  assert.match(c, /^__Host-atlas_token=;/); for (const a of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/']) assert.ok(c.includes(a), a); assert.ok(!/domain=/i.test(c))
})
test('tamanho do corpo JSON e tipo de conteúdo são limitados', async () => {
  const big = await signedRequest(app.base, { method: 'POST', path: '/api/auth/login', ip: ip(), body: JSON.stringify({ nick: 'a'.repeat(400000) }) }); assert.equal(big.status, 413)
  const txt = await signedRequest(app.base, { method: 'POST', path: '/api/auth/login', ip: ip(), body: 'nick=a', headers: { 'content-type': 'text/plain' } }); assert.equal(txt.status, 415)
})
test('rota inexistente em /api => 404 (rota autenticada devolve 401 antes)', async () => { assert.equal((await signedRequest(app.base, { path: '/api/nao-existe', ip: ip() })).status, 401) })
