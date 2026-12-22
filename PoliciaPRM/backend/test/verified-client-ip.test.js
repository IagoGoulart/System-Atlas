import './helpers/env.js'
import assert from 'node:assert/strict'; import test from 'node:test'
import { createVerifyClientIp } from '../src/middlewares/verified-client-ip.js'; import { SECRET } from './helpers/env.js'; import { signProxyRequest } from '../src/utils/proxy-signature.js'

const silent = { error() {}, warn() {} }
function run(mw, { method = 'GET', url = '/api/x', path = '/x', headers = {}, ip = '10.0.0.9' } = {}) {
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]))
  const req = { method, originalUrl: url, path, ip, get: n => lower[n.toLowerCase()] }
  const out = { nextCalled: false, status: null, body: null }
  const res = { status(c) { out.status = c; return this }, json(b) { out.body = b; return this } }
  mw(req, res, () => { out.nextCalled = true }); return { req, out }
}
const sign = (method, url, ip, ts = Math.floor(Date.now() / 1000)) => ({ 'x-atlas-client-ip': ip, 'x-atlas-timestamp': String(ts), 'x-atlas-signature': signProxyRequest(SECRET, String(ts), method, url, ip).toString('hex') })

test('produção: sem assinatura => 403 e next() não é chamado', () => {
  const { out } = run(createVerifyClientIp({ secret: SECRET, production: true, logger: silent })); assert.equal(out.status, 403); assert.equal(out.nextCalled, false)
})
test('produção: cabeçalhos de IP forjados pelo navegador não têm efeito (403)', () => {
  const mw = createVerifyClientIp({ secret: SECRET, production: true, logger: silent })
  for (const h of [{ 'X-Forwarded-For': '1.2.3.4' }, { 'X-Real-IP': '1.2.3.4' }, { 'CF-Connecting-IP': '1.2.3.4' }, { 'X-Atlas-Client-IP': '1.2.3.4' }]) assert.equal(run(mw, { headers: h }).out.status, 403)
})
test('produção: assinatura válida => usa o IP ASSINADO, ignorando X-Forwarded-For', () => {
  const mw = createVerifyClientIp({ secret: SECRET, production: true, logger: silent })
  const { req, out } = run(mw, { url: '/api/x', headers: { ...sign('GET', '/api/x', '198.51.100.7'), 'X-Forwarded-For': '6.6.6.6' } })
  assert.equal(out.nextCalled, true); assert.equal(req.clientIp, '198.51.100.7'); assert.equal(req.clientIpVerified, true)
})
test('produção: assinatura expirada ou de outro caminho => 403', () => {
  const mw = createVerifyClientIp({ secret: SECRET, production: true, logger: silent })
  assert.equal(run(mw, { url: '/api/x', headers: sign('GET', '/api/x', '198.51.100.7', Math.floor(Date.now() / 1000) - 3600) }).out.status, 403)
  assert.equal(run(mw, { url: '/api/y', headers: sign('GET', '/api/x', '198.51.100.7') }).out.status, 403)
})
test('produção: sem ATLAS_PROXY_SECRET => 503 (nunca libera)', () => {
  const { out } = run(createVerifyClientIp({ secret: undefined, production: true, logger: silent })); assert.equal(out.status, 503); assert.equal(out.nextCalled, false)
})
test('produção: /api/health GET/HEAD passa sem assinatura; outros métodos e rotas não', () => {
  const mw = createVerifyClientIp({ secret: SECRET, production: true, logger: silent })
  assert.equal(run(mw, { path: '/health', url: '/api/health' }).out.nextCalled, true); assert.equal(run(mw, { method: 'HEAD', path: '/health', url: '/api/health' }).out.nextCalled, true)
  assert.equal(run(mw, { method: 'POST', path: '/health', url: '/api/health' }).out.status, 403); assert.equal(run(mw, { path: '/health/x', url: '/api/health/x' }).out.status, 403)
})
test('desenvolvimento sem segredo: funciona e usa o IP do socket', () => {
  const { req, out } = run(createVerifyClientIp({ secret: undefined, production: false, logger: silent }), { ip: '::1' }); assert.equal(out.nextCalled, true); assert.equal(req.clientIp, '::1'); assert.equal(req.clientIpVerified, false)
})
test('desenvolvimento com segredo: sem cabeçalhos passa (socket); com assinatura inválida é rejeitado', () => {
  const mw = createVerifyClientIp({ secret: SECRET, production: false, logger: silent })
  assert.equal(run(mw).out.nextCalled, true)
  const bad = { ...sign('GET', '/api/x', '198.51.100.7'), 'x-atlas-signature': 'a'.repeat(64) }; assert.equal(run(mw, { headers: bad }).out.status, 403)
  assert.equal(run(mw, { headers: { 'X-Forwarded-For': '1.2.3.4' } }).req.clientIp, '10.0.0.9') // XFF continua ignorado
})
