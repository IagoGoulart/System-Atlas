import './helpers/env.js'
import assert from 'node:assert/strict'; import test from 'node:test'
import { ipKey } from '../src/middlewares/security.js'
test('ipKey: IPv4 fica igual; IPv4 mapeado em IPv6 vira IPv4', () => { assert.equal(ipKey('203.0.113.9'), '203.0.113.9'); assert.equal(ipKey('::ffff:203.0.113.9'), '203.0.113.9') })
test('ipKey: IPv6 é agrupado por /64 (trocar o final do endereço não foge do limite)', () => {
  const a = ipKey('2001:db8:aaaa:bbbb::1'); assert.equal(a, ipKey('2001:db8:aaaa:bbbb:1234:5678:9abc:def0')); assert.equal(a, ipKey('2001:0db8:aaaa:bbbb:0:0:0:2')); assert.notEqual(a, ipKey('2001:db8:aaaa:cccc::1')); assert.equal(a, '2001:db8:aaaa:bbbb::/64')
})
test('ipKey: formas especiais e ausência de IP', () => { assert.equal(ipKey('::1'), '0:0:0:0::/64'); assert.equal(ipKey('fe80::1%eth0'), 'fe80:0:0:0::/64'); assert.equal(ipKey(undefined), 'sem-ip') })
