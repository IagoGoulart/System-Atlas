import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import test from 'node:test'
import { MAX_AGE_SECONDS, MAX_FUTURE_SKEW_SECONDS, verifyProxyRequest } from '../src/utils/proxy-signature.js'

const secret = 'a'.repeat(64)
const now = 1_750_000_000_000
const timestamp = String(Math.floor(now / 1000))
const method = 'POST'
const originalUrl = '/api/auth/login?source=web'
const ip = '203.0.113.42'

function request({ requestMethod = method, path = originalUrl, clientIp = ip, requestTimestamp = timestamp, signingSecret = secret } = {}) {
  const signature = createHmac('sha256', signingSecret)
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
const at = seconds => now + seconds * 1000

test('accepts a valid signed client IP', () => {
  assert.equal(verifyProxyRequest(request(), secret, now), ip)
})

test('accepts IPv6 client addresses', () => {
  assert.equal(verifyProxyRequest(request({ clientIp: '2001:db8::1' }), secret, now), '2001:db8::1')
})

test('rejects a signature replayed outside the timestamp window', () => {
  assert.equal(verifyProxyRequest(request(), secret, now + 61_000 + MAX_AGE_SECONDS * 1000), null)
})

test('uses MAX_AGE_SECONDS: accepts exactly at the limit, rejects one second later', () => {
  assert.equal(verifyProxyRequest(request(), secret, at(MAX_AGE_SECONDS)), ip)
  assert.equal(verifyProxyRequest(request(), secret, at(MAX_AGE_SECONDS + 1)), null)
})

test('rejects timestamps in the future beyond the allowed clock skew', () => {
  assert.equal(verifyProxyRequest(request(), secret, at(-MAX_FUTURE_SKEW_SECONDS)), ip)
  assert.equal(verifyProxyRequest(request(), secret, at(-MAX_FUTURE_SKEW_SECONDS - 1)), null)
  const farFuture = request({ requestTimestamp: String(Math.floor(now / 1000) + 3600) })
  assert.equal(verifyProxyRequest(farFuture, secret, now), null)
})

test('rejects malformed timestamps', () => {
  for (const bad of ['abc', '123', '17500000001', '-175000000', '1750000000.5', ' 1750000000']) {
    assert.equal(verifyProxyRequest(request({ requestTimestamp: bad }), secret, now), null, bad)
  }
})

test('rejects a signature when the method, path, or client IP is changed', () => {
  for (const change of [
    req => { req.method = 'DELETE' },
    req => { req.originalUrl = '/api/auth/logout' },
    req => { req.originalUrl = '/api/auth/login?source=web&x=1' },
    req => { req.headers['x-atlas-client-ip'] = '203.0.113.43' },
    req => { req.headers['x-atlas-timestamp'] = String(Number(timestamp) + 1) }
  ]) {
    const signedRequest = request()
    change(signedRequest)
    assert.equal(verifyProxyRequest(signedRequest, secret, now), null)
  }
})

test('rejects a signature made with another secret, or a flipped signature bit', () => {
  assert.equal(verifyProxyRequest(request({ signingSecret: 'b'.repeat(64) }), secret, now), null)
  const r = request(); const sig = r.headers['x-atlas-signature']
  r.headers['x-atlas-signature'] = (sig[0] === '0' ? '1' : '0') + sig.slice(1)
  assert.equal(verifyProxyRequest(r, secret, now), null)
})

test('rejects signatures with the wrong length or non-hex characters without throwing', () => {
  for (const bad of ['', 'abc', 'g'.repeat(64), 'a'.repeat(63), 'a'.repeat(65)]) {
    const r = request(); r.headers['x-atlas-signature'] = bad
    assert.equal(verifyProxyRequest(r, secret, now), null)
  }
})

test('rejects missing signatures, missing secret and invalid IP addresses', () => {
  assert.equal(verifyProxyRequest({ get: () => undefined }, secret, now), null)
  assert.equal(verifyProxyRequest(request(), undefined, now), null)
  assert.equal(verifyProxyRequest(request({ clientIp: 'not-an-ip' }), secret, now), null)
  assert.equal(verifyProxyRequest(request({ clientIp: '999.1.1.1' }), secret, now), null)
})
