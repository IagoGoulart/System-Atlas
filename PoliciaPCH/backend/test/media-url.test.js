import './helpers/env.js'
import assert from 'node:assert/strict'; import test from 'node:test'
import { createMediaUrls } from '../src/utils/media-url.js'; import { clean } from '../src/utils/sanitize.js'; import { uploadUrl } from '../src/utils/http.js'

const HEX = '0123456789abcdef0123456789abcdef'; const u = createMediaUrls({ cloudName: 'raimvu5c', folder: 'system-atlas' })
const good = `https://res.cloudinary.com/raimvu5c/image/upload/v1712345678/system-atlas/${HEX}.jpg`
test('reconhece URL do Cloudinary da nossa conta e extrai o public_id', () => { assert.equal(u.publicIdFromUrl(good), `system-atlas/${HEX}`); assert.equal(u.isImageUrl(good), true); assert.equal(u.publicIdFromUrl(good.replace('v1712345678/', '')), `system-atlas/${HEX}`) })
test('reconhece o caminho legado /uploads/<hex>.<ext> (sem public_id)', () => { assert.equal(u.isLegacyUrl(`/uploads/${HEX}.png`), true); assert.equal(u.publicIdFromUrl(`/uploads/${HEX}.png`), null); assert.equal(u.isImageUrl(`/uploads/${HEX}.png`), true) })
test('rejeita URLs de outra conta, outro host, pasta errada, extensão perigosa, parâmetros e traversal', () => {
  for (const bad of [good.replace('raimvu5c', 'outraconta'), good.replace('res.cloudinary.com', 'res.cloudinary.com.evil.test'), good.replace('system-atlas', 'outra-pasta'), good.replace('.jpg', '.svg'), good.replace('.jpg', '.jpg?x=1'), good.replace('.jpg', '.jpg#a'),
    good.replace('https://', 'http://'), good.replace('/image/upload/', '/raw/upload/'), good.replace('/image/upload/', '/image/fetch/'), good.replace('system-atlas/', 'system-atlas/../'), good.replace(HEX, HEX.toUpperCase()), good.replace(HEX, HEX.slice(1)),
    `/uploads/../${HEX}.png`, `/uploads/${HEX}.svg`, `//evil.test/${HEX}.png`, 'javascript:alert(1)', '', null, undefined, 42])
    assert.equal(u.isImageUrl(bad), false, String(bad))
})
test('sem Cloudinary configurado só o legado é aceito', () => { const n = createMediaUrls({ cloudName: undefined, folder: 'system-atlas' }); assert.equal(n.isImageUrl(good), false); assert.equal(n.isImageUrl(`/uploads/${HEX}.png`), true); assert.deepEqual(n.publicIdsInHtml(`<img src="${good}">`), []) })
test('publicIdsInHtml acha as imagens dentro do HTML, sem duplicar', () => { assert.deepEqual(u.publicIdsInHtml(`<p><img src="${good}"><img src="${good}"> <img src="/uploads/${HEX}.png"></p>`), [`system-atlas/${HEX}`]) })
test('isOwnPublicId: só a nossa pasta pode ser apagada', () => { assert.equal(u.isOwnPublicId(`system-atlas/${HEX}`), true); for (const bad of [HEX, `outra/${HEX}`, `system-atlas/${HEX}/x`, `system-atlas/../${HEX}`, '', null, `system-atlas/${HEX}.jpg`]) assert.equal(u.isOwnPublicId(bad), false, String(bad)) })
test('zod uploadUrl (usa as variáveis do ambiente de teste: cloud "testcloud")', () => {
  assert.equal(uploadUrl.safeParse(`/uploads/${HEX}.webp`).success, true); assert.equal(uploadUrl.safeParse(`https://res.cloudinary.com/testcloud/image/upload/v1/system-atlas/${HEX}.png`).success, true)
  assert.equal(uploadUrl.safeParse(good).success, false); assert.equal(uploadUrl.safeParse('https://evil.test/a.png').success, false)
})
test('sanitize: mantém <img> do Cloudinary da nossa conta e do legado; remove externas, outra conta e scripts (XSS)', () => {
  const ok = `https://res.cloudinary.com/testcloud/image/upload/v1/system-atlas/${HEX}.png`
  const out = clean(`<p>oi</p><img src="${ok}" alt="a" class="img-md"><img src="/uploads/${HEX}.gif"><img src="https://evil.test/x.png"><img src="${good}"><img src="javascript:alert(1)"><img src="${ok}" onerror="alert(1)"><script>alert(1)</script><a href="javascript:alert(1)">x</a>`)
  assert.ok(out.includes(ok)); assert.ok(out.includes(`/uploads/${HEX}.gif`)); assert.ok(!out.includes('evil.test')); assert.ok(!out.includes('raimvu5c')); assert.ok(!/onerror|<script|javascript:/i.test(out))
})
