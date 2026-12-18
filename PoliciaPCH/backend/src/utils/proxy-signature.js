import { createHmac, timingSafeEqual } from 'node:crypto'
import { isIP } from 'node:net'

// Assinatura enviada pelo proxy da Vercel (frontend/api/proxy.js). Os dois lados precisam usar EXATAMENTE
// o mesmo formato: `${timestamp}\n${METHOD}\n${caminho+query}\n${ip}` assinado com HMAC-SHA256 (hex).
export const MAX_AGE_SECONDS = 120 // folga para a Vercel -> Render (inclui a "acordada" do Render após inatividade)
export const MAX_FUTURE_SKEW_SECONDS = 30 // diferença de relógio tolerada entre Vercel e Render
export const SIGNATURE_HEADERS = ['x-atlas-client-ip', 'x-atlas-timestamp', 'x-atlas-signature']

export const signProxyRequest = (secret, timestamp, method, path, ip) =>
  createHmac('sha256', secret)
    .update(`${timestamp}\n${method}\n${path}\n${ip}`)
    .digest()

// Há algum cabeçalho de assinatura na requisição? (não diz se é válido)
export const hasProxySignatureHeaders = req => SIGNATURE_HEADERS.some(name => req.get(name) !== undefined)

// Devolve o IP assinado quando a assinatura é válida e recente; caso contrário, null.
export function verifyProxyRequest(req, secret, now = Date.now()) {
  if (!secret) return null

  const ip = req.get('x-atlas-client-ip')
  const timestamp = req.get('x-atlas-timestamp')
  const signature = req.get('x-atlas-signature')
  if (!ip || !timestamp || !signature || isIP(ip) === 0 || !/^\d{10}$/.test(timestamp) || !/^[a-f\d]{64}$/i.test(signature)) return null

  // age > 0: assinatura do passado (expirada se passar de MAX_AGE_SECONDS); age < 0: timestamp no futuro.
  const age = Math.floor(now / 1000) - Number(timestamp)
  if (age > MAX_AGE_SECONDS || age < -MAX_FUTURE_SKEW_SECONDS) return null

  const expected = signProxyRequest(secret, timestamp, req.method, req.originalUrl, ip)
  const received = Buffer.from(signature, 'hex') // 32 bytes (validado acima), mesmo tamanho de `expected`
  return timingSafeEqual(expected, received) ? ip : null
}
