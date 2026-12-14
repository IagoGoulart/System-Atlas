import 'dotenv/config'; import { z } from 'zod'
const schema = z.object({ NODE_ENV: z.enum(['development', 'production', 'test']).default('development'), PORT: z.coerce.number().default(3333),
  DATABASE_URL: z.string().min(1), DB_SSL: z.enum(['true', 'false']).default('false'), JWT_SECRET: z.string().min(32, 'JWT_SECRET precisa ter pelo menos 32 caracteres'),
  FRONTEND_URL: z.string().url().transform(s => s.replace(/\/$/, '')), ATLAS_PROXY_SECRET: z.string().regex(/^[a-f\d]{64}$/i, 'ATLAS_PROXY_SECRET precisa ter 64 caracteres hexadecimais').optional(),
  HABBO_API_BASE: z.string().url().default('https://www.habbo.com.br/api/public'), VPN_CHECK_URL: z.string().optional(), UPLOAD_DIR: z.string().default('uploads'), SHIELD: z.enum(['on', 'log', 'off']).optional() })
  .superRefine((config, ctx) => {
    if (config.NODE_ENV === 'production' && !config.ATLAS_PROXY_SECRET) {
      ctx.addIssue({ code: 'custom', path: ['ATLAS_PROXY_SECRET'], message: 'obrigatório em produção' })
    }
  })
const r = schema.safeParse(process.env)
if (!r.success) { console.error('Configuração inválida no .env:', r.error.issues.map(i => `${i.path.join('.')}: ${i.message}`)); process.exit(1) }
export const env = r.data
