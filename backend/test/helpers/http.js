import http from 'node:http'; import { SECRET, FRONTEND } from './env.js'; import { signProxyRequest } from '../../src/utils/proxy-signature.js'
// Cabeçalhos que o proxy da Vercel enviaria (mesmo formato de frontend/api/proxy.js).
export function signedHeaders({ method = 'GET', path, ip = '203.0.113.10', secret = SECRET, ts = Math.floor(Date.now() / 1000), extra = {} }) {
  return { 'x-atlas-client-ip': ip, 'x-atlas-timestamp': String(ts), 'x-atlas-signature': signProxyRequest(secret, String(ts), method, path, ip).toString('hex'), ...extra }
}
export const request = (base, { method = 'GET', path, headers = {}, body }) => new Promise((resolve, reject) => { // http cru: não normaliza o caminho (permite testar ../ e %2e%2e)
  const u = new URL(base); const payload = body === undefined ? null : (typeof body === 'string' ? body : JSON.stringify(body))
  const h = { ...headers }; if (payload !== null) { h['content-type'] ??= 'application/json'; h['content-length'] = Buffer.byteLength(payload) }
  const req = http.request({ host: u.hostname, port: u.port, method, path, headers: h }, res => { let data = ''; res.on('data', c => (data += c)); res.on('end', () => { let json = null; try { json = JSON.parse(data) } catch {} resolve({ status: res.statusCode, headers: res.headers, text: data, json }) }) })
  req.on('error', reject); if (payload !== null) req.write(payload); req.end()
})
// Atalho: requisição já assinada, com Origin correto para métodos que alteram dados
export const signedRequest = (base, { method = 'GET', path, ip, body, headers = {}, origin = FRONTEND, ts, secret }) =>
  request(base, { method, path, body, headers: { ...(['GET', 'HEAD'].includes(method) ? {} : { origin }), ...signedHeaders({ method, path, ip, ts, secret }), ...headers } })
export async function startApp(createApp) { const server = createApp().listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r)); return { base: `http://127.0.0.1:${server.address().port}`, close: () => new Promise(r => { server.closeAllConnections?.(); server.close(r) }) } }
