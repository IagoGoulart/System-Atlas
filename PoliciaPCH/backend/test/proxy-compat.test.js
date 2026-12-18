import { SECRET, FRONTEND } from './helpers/env.js'
import assert from 'node:assert/strict'; import test, { before, after } from 'node:test'; import http from 'node:http'; import https from 'node:https'; import { Readable } from 'node:stream'
console.info = () => {}; console.warn = () => {}; console.error = () => {}
const { createApp } = await import('../src/app.js'); const { startApp } = await import('./helpers/http.js')
let app; const realRequest = https.request
before(async () => { app = await startApp(createApp) })
after(async () => { https.request = realRequest; await app.close() })

// Executa o frontend/api/proxy.js REAL; só redireciona a chamada https (Render) para o backend local, preservando método, caminho e cabeçalhos.
async function viaProxy({ method = 'GET', url, headers = {}, body, secret = SECRET }) {
  https.request = (opts, cb) => { const u = new URL(app.base); return http.request({ host: u.hostname, port: u.port, method: opts.method, path: opts.path, headers: opts.headers }, cb) }
  process.env.ATLAS_PROXY_SECRET = secret
  const { default: handler } = await import('../../frontend/api/proxy.js?' + Math.random())
  const req = Readable.from(body === undefined ? [] : [Buffer.from(body)]); Object.assign(req, { method, url, headers: { 'x-real-ip': '198.51.100.77', host: 'atlas.example.com', ...headers } })
  return new Promise(resolve => { const chunks = []; const res = { statusCode: 0, headers: {}, writableEnded: false, setHeader(k, v) { this.headers[k] = v }, write(c) { chunks.push(Buffer.from(c)); return true }, end(c) { if (c) chunks.push(Buffer.from(c)); this.writableEnded = true; resolve({ status: this.statusCode, headers: this.headers, text: Buffer.concat(chunks).toString() }) }, on() { return this }, once() { return this }, emit() { return true }, removeListener() { return this } }; handler(req, res) })
}
const rewrite = p => `/api/proxy?__atlas_path=${p.replace(/^\/api\//, '').split('?')[0]}${p.includes('?') ? '&' + p.split('?')[1] : ''}` // o que o rewrite da Vercel entrega à função

test('assinatura do proxy da Vercel é ACEITA pelo backend (rota protegida responde 401, não 403)', async () => { assert.equal((await viaProxy({ url: rewrite('/api/auth/me') })).status, 401) })
test('query string e nickname com acento/espaço são encaminhados e assinados corretamente', async () => {
  assert.equal((await viaProxy({ url: rewrite('/api/users/Jo%C3%A3o?page=2&q=a%20b') })).status, 401); assert.equal((await viaProxy({ url: rewrite('/api/members?q=x&status=ativo') })).status, 401)
})
test('POST com corpo JSON e Origin chega íntegro (validação do corpo responde 400 = passou por assinatura e CSRF)', async () => {
  const r = await viaProxy({ method: 'POST', url: rewrite('/api/auth/login'), headers: { origin: FRONTEND, 'content-type': 'application/json', 'content-length': '2' }, body: '{}' }); assert.equal(r.status, 400)
})
test('POST sem o Origin do site é barrado pelo backend (403)', async () => { assert.equal((await viaProxy({ method: 'POST', url: rewrite('/api/auth/logout'), headers: { 'content-type': 'application/json' } })).status, 403) })
test('cookie de logout (Set-Cookie) volta intacto para o navegador', async () => {
  const r = await viaProxy({ method: 'POST', url: rewrite('/api/auth/logout'), headers: { origin: FRONTEND } }); assert.equal(r.status, 200); assert.match([].concat(r.headers['set-cookie']).join(';'), /SameSite=Strict/)
})
test('segredo diferente entre Vercel e Render => 403 (como identificar o erro de configuração)', async () => { assert.equal((await viaProxy({ url: rewrite('/api/auth/me'), secret: 'cd'.repeat(32) })).status, 403) })
test('cabeçalhos de IP enviados pelo navegador não alteram o IP assinado; sem x-real-ip o proxy recusa (503)', async () => {
  assert.equal((await viaProxy({ url: rewrite('/api/auth/me'), headers: { 'x-forwarded-for': '6.6.6.6', 'x-atlas-client-ip': '6.6.6.6', 'x-atlas-signature': 'a'.repeat(64) } })).status, 401)
  const r = await viaProxy({ url: rewrite('/api/auth/me'), headers: { 'x-real-ip': undefined } }); assert.equal(r.status, 503)
})
test('caminhos inválidos (.. , vazio, __atlas_path repetido) são recusados pelo proxy (503) sem chegar ao backend', async () => {
  for (const u of ['/api/proxy?__atlas_path=../etc', '/api/proxy', '/api/proxy?__atlas_path=a&__atlas_path=b', '/api/proxy?__atlas_path=/abs', '/api/proxy?__atlas_path=a//b']) assert.equal((await viaProxy({ url: u })).status, 503, u)
})
