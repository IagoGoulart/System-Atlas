import { createHmac, timingSafeEqual } from 'node:crypto'
import { isIP } from 'node:net'

const MAX_AGE_SECONDS = 60

const signatureFor = (secret, timestamp, method, path, ip) =>
  createHmac('sha256', secret)
    .update(`${timestamp}\n${method}\n${path}\n${ip}`)
    .digest()

export function verifyProxyRequest(req, secret, now = Date.now()) {
  if (!secret) return null

  const ip = req.get('x-atlas-client-ip')
  const timestamp = req.get('x-atlas-timestamp')
  const signature = req.get('x-atlas-signature')
  if (!ip || !timestamp || !signature || isIP(ip) === 0 || !/^\d{10}$/.test(timestamp) || !/^[a-f\d]{64}$/i.test(signature)) return null

  const age = Math.abs(Math.floor(now / 1000) - Number(timestamp))
  if (age > MAX_AGE_SECONDS) return null

  const expected = signatureFor(secret, timestamp, req.method, req.originalUrl, ip)
  const received = Buffer.from(signature, 'hex')
  return timingSafeEqual(expected, received) ? ip : null
}
