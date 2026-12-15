import assert from 'node:assert/strict'; import test from 'node:test'; import { spawnSync } from 'node:child_process'
const base = { PATH: process.env.PATH, DOTENV_CONFIG_PATH: '/arquivo-inexistente.env', // ignora o .env real da pasta: o teste só vale com as variáveis abaixo
   DATABASE_URL: 'postgres://x:x@localhost/x', JWT_SECRET: 'j'.repeat(40), FRONTEND_URL: 'https://atlas.example.com/' }
const load = extra => spawnSync(process.execPath, ['--input-type=module', '-e', "const { env, cloudinaryConfigured } = await import('./src/config/env.js'); console.log(JSON.stringify({ f: env.FRONTEND_URL, c: cloudinaryConfigured, folder: env.CLOUDINARY_FOLDER, p: env.ATLAS_PROXY_SECRET ?? null }))"], { env: { ...base, ...extra }, cwd: new URL('..', import.meta.url), encoding: 'utf8' })
const CLD = { CLOUDINARY_CLOUD_NAME: 'raimvu5c', CLOUDINARY_API_KEY: '123456789012345', CLOUDINARY_API_SECRET: 'segredo-ficticio' }
test('desenvolvimento: .env.example em branco (ATLAS_PROXY_SECRET= e Cloudinary vazio) inicia; barra final da URL é removida', () => { const r = load({ NODE_ENV: 'development', ATLAS_PROXY_SECRET: '', CLOUDINARY_API_KEY: '', SHIELD: '', VPN_CHECK_URL: '' }); assert.equal(r.status, 0, r.stderr); const o = JSON.parse(r.stdout); assert.equal(o.f, 'https://atlas.example.com'); assert.equal(o.c, false); assert.equal(o.folder, 'system-atlas') })
test('falta de DATABASE_URL / JWT_SECRET / FRONTEND_URL derruba a inicialização com mensagem clara', () => { for (const k of ['DATABASE_URL', 'JWT_SECRET', 'FRONTEND_URL']) { const r = load({ NODE_ENV: 'development', [k]: '' }); assert.notEqual(r.status, 0, k); assert.match(r.stderr, new RegExp(k)) } })
test('produção exige ATLAS_PROXY_SECRET e as três variáveis do Cloudinary', () => {
  let r = load({ NODE_ENV: 'production', ...CLD }); assert.notEqual(r.status, 0); assert.match(r.stderr, /ATLAS_PROXY_SECRET/)
  r = load({ NODE_ENV: 'production', ATLAS_PROXY_SECRET: 'ab'.repeat(32) }); assert.notEqual(r.status, 0); assert.match(r.stderr, /CLOUDINARY_API_SECRET/)
  r = load({ NODE_ENV: 'production', ATLAS_PROXY_SECRET: 'ab'.repeat(32), ...CLD }); assert.equal(r.status, 0, r.stderr); assert.equal(JSON.parse(r.stdout).c, true)
})
test('Cloudinary parcial é recusado; segredo do proxy com formato errado é recusado', () => {
  let r = load({ NODE_ENV: 'development', CLOUDINARY_CLOUD_NAME: 'raimvu5c' }); assert.notEqual(r.status, 0); assert.match(r.stderr, /juntas/)
  r = load({ NODE_ENV: 'development', ATLAS_PROXY_SECRET: 'curto' }); assert.notEqual(r.status, 0); assert.match(r.stderr, /64 caracteres/)
})
