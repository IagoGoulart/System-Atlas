import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import test from 'node:test'
import { verifyProxyRequest } from '../src/utils/proxy-signature.js'

const secret = 'a'.repeat(64)
const now = 1_750_000_000_000
const timestamp = String(Math.floor(now / 1000))
const method = 'POST'
const originalUrl = '/api/auth/login?source=web'
const ip = '203.0.113.42'

function request({ requestMethod = method, path = originalUrl, clientIp = ip, requestTimestamp = timestamp } = {}) {
  const signature = createHmac('sha256', secret)
    .update(`${requestTimestamp}\n${requestMethod}\n${path}\n${clientIp}`)
    .digest('hex')
  const headers = {
    'x-atlas-client-ip': clientIp,
    'x-atlas-timestamp': requestTimestamp,
    'x-atlas-signature': signature
  }
  return {
    method: requestMethod,
    originalUrl: path,
    headers,
    get: name => headers[name.toLowerCase()]
  }
}

test('accepts a valid signed client IP', () => {
  assert.equal(verifyProxyRequest(request(), secret, now), ip)
})

test('rejects a signature replayed outside the timestamp window', () => {
  assert.equal(verifyProxyRequest(request(), secret, now + 61_000), null)
})

test('rejects a signature when the method, path, or client IP is changed', () => {
  for (const change of [
    req => { req.method = 'DELETE' },
    req => { req.originalUrl = '/api/auth/logout' },
    req => { req.headers['x-atlas-client-ip'] = '203.0.113.43' }
  ]) {
    const signedRequest = request()
    change(signedRequest)
    assert.equal(verifyProxyRequest(signedRequest, secret, now), null)
  }
})

test('rejects missing signatures and invalid IP addresses', () => {
  assert.equal(verifyProxyRequest({ get: () => undefined }, secret, now), null)
  assert.equal(verifyProxyRequest(request({ clientIp: 'not-an-ip' }), secret, now), null)
})
