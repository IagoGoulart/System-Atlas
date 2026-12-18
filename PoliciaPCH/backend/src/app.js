import express from 'express'; import helmet from 'helmet'; import cors from 'cors'; import cookieParser from 'cookie-parser'
import { env } from './config/env.js'; import routes from './routes/index.js'
import { globalLimiter, originGuard } from './middlewares/security.js'; import { shield } from './middlewares/shield.js'; import { errorHandler, notFound } from './middlewares/error.js'
import { verifyClientIp } from './middlewares/verified-client-ip.js'
// Monta o app Express (sem abrir porta) para o server.js e para os testes. A ordem dos middlewares importa:
// IP verificado -> escudo -> cabeçalhos -> CORS -> arquivos legados -> limite geral -> corpo/cookies -> origem (CSRF) -> rotas.
export function createApp() {
  const app = express(); app.disable('x-powered-by'); app.set('etag', false); app.set('trust proxy', 0) // nunca confia em X-Forwarded-For; o IP vem assinado pelo proxy
  app.use('/api', verifyClientIp)
  app.use(shield) // primeiro de tudo: barra varreduras antes de gastar recursos
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' }, hsts: { maxAge: 31536000, includeSubDomains: true } })); app.use((req, res, next) => { res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()'); res.setHeader('Cache-Control', 'no-store'); next() }) // cabeçalhos de segurança (HSTS, nosniff, frame, etc.)
  const authLogPaths = new Set(['/api/auth/login', '/api/auth/me', '/api/notifications'])
  app.use((req, res, next) => {
    if (!authLogPaths.has(req.path)) return next()
    const startedAt = Date.now()
    res.on('finish', () => console.info(JSON.stringify({ event: 'auth_request', method: req.method, path: req.path, status: res.statusCode, durationMs: Date.now() - startedAt, clientIpVerified: Boolean(req.clientIpVerified) })))
    next()
  })
  app.use(cors({ origin: env.FRONTEND_URL, credentials: true }))
  // Imagens LEGADAS (disco local). Ficam antes do limite geral: chegam pela Vercel sem IP verificável e dividiriam um único contador entre todos os usuários.
  // As novas ficam no Cloudinary e não passam por aqui.
  app.use('/uploads', express.static(env.UPLOAD_DIR, { dotfiles: 'deny', index: false, setHeaders: res => { res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'") } }))
  app.use(globalLimiter); app.use(express.json({ limit: '300kb' })); app.use(cookieParser()); app.use(originGuard)
  app.get('/api/health', (req, res) => res.json({ ok: true })); app.use('/api', routes); app.use(notFound); app.use(errorHandler)
  return app
}
