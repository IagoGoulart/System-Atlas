import 'dotenv/config'; import { z } from 'zod'
// Variável em branco no .env (ex.: "ATLAS_PROXY_SECRET=") vale como "não definida".
const opt = s => z.preprocess(v => (typeof v === 'string' && v.trim() === '' ? undefined : v), s.optional())
const schema = z.object({ NODE_ENV: z.enum(['development', 'production', 'test']).default('development'), PORT: z.coerce.number().default(3333),
  DATABASE_URL: z.string().min(1), DB_SSL: z.enum(['true', 'false']).default('false'), JWT_SECRET: z.string().min(32, 'JWT_SECRET precisa ter pelo menos 32 caracteres'),
  FRONTEND_URL: z.string().url().transform(s => s.replace(/\/$/, '')), ATLAS_PROXY_SECRET: opt(z.string().regex(/^[a-f\d]{64}$/i, 'ATLAS_PROXY_SECRET precisa ter 64 caracteres hexadecimais')),
  HABBO_API_BASE: z.string().url().default('https://www.habbo.com.br/api/public'), VPN_CHECK_URL: opt(z.string()), UPLOAD_DIR: z.string().default('uploads'), SHIELD: opt(z.enum(['on', 'log', 'off'])),
  // Cloudinary (armazenamento permanente das imagens). Configure SOMENTE no backend (Render / .env local); nunca no frontend.
  CLOUDINARY_CLOUD_NAME: opt(z.string().regex(/^[A-Za-z0-9_-]+$/, 'CLOUDINARY_CLOUD_NAME inválido')), CLOUDINARY_API_KEY: opt(z.string().regex(/^\d{4,32}$/, 'CLOUDINARY_API_KEY deve conter só números')), CLOUDINARY_API_SECRET: opt(z.string().min(8)),
  CLOUDINARY_FOLDER: opt(z.string().regex(/^[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*$/, 'CLOUDINARY_FOLDER inválida')).default('system-atlas'),
  MEDIA_ORPHAN_SWEEP: opt(z.enum(['on', 'off'])).default('off') }) // on = apaga do Cloudinary imagens enviadas há mais de 48h e que nenhum registro usa
  .superRefine((config, ctx) => {
    if (config.NODE_ENV === 'production' && !config.ATLAS_PROXY_SECRET) {
      ctx.addIssue({ code: 'custom', path: ['ATLAS_PROXY_SECRET'], message: 'obrigatório em produção' })
    }
    const cld = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']; const filled = cld.filter(k => config[k])
    if (filled.length && filled.length < cld.length) for (const k of cld.filter(k => !config[k])) ctx.addIssue({ code: 'custom', path: [k], message: 'defina as três variáveis do Cloudinary juntas' })
    if (config.NODE_ENV === 'production' && filled.length === 0) for (const k of cld) ctx.addIssue({ code: 'custom', path: [k], message: 'obrigatório em produção (armazenamento das imagens)' })
  })
const r = schema.safeParse(process.env)
if (!r.success) { console.error('Configuração inválida no .env:', r.error.issues.map(i => `${i.path.join('.')}: ${i.message}`)); process.exit(1) }
export const env = r.data
export const cloudinaryConfigured = Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET)
