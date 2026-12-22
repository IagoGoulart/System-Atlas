// Importe ESTE arquivo antes de qualquer módulo de src/ (o src/config/env.js lê process.env uma única vez, na importação).
// Valores 100% fictícios, só para os testes. Cada arquivo de teste roda em um processo próprio (node --test), então não há vazamento entre eles.
export const SECRET = 'ab'.repeat(32)
export const FRONTEND = 'https://atlas.example.com'
export function useEnv(overrides = {}) {
  for (const k of ['ATLAS_PROXY_SECRET', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET', 'SHIELD', 'VPN_CHECK_URL']) delete process.env[k]
  Object.assign(process.env, { NODE_ENV: 'production', PORT: '0', DATABASE_URL: 'postgres://teste:teste@127.0.0.1:1/teste', JWT_SECRET: 'j'.repeat(48), FRONTEND_URL: FRONTEND, ATLAS_PROXY_SECRET: SECRET,
    CLOUDINARY_CLOUD_NAME: 'testcloud', CLOUDINARY_API_KEY: '123456789012345', CLOUDINARY_API_SECRET: 'segredo-ficticio-de-teste', CLOUDINARY_FOLDER: 'system-atlas', SHIELD: 'on', UPLOAD_DIR: 'test/.tmp-uploads' }, overrides)
  for (const [k, v] of Object.entries(process.env)) if (v === undefined || v === 'undefined') delete process.env[k]
}
useEnv()
