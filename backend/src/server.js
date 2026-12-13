import express from 'express'; import helmet from 'helmet'; import cors from 'cors'; import cookieParser from 'cookie-parser'
import { env } from './config/env.js'; import { pool } from './config/database.js'; import routes from './routes/index.js'
import { globalLimiter, originGuard } from './middlewares/security.js'; import { shield } from './middlewares/shield.js'; import { errorHandler, notFound } from './middlewares/error.js'
const app = express(); app.disable('x-powered-by'); app.set('etag', false); app.set('trust proxy', env.TRUST_PROXY); app.use(shield) // primeiro de tudo: barra varreduras antes de gastar recursos
app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' }, hsts: { maxAge: 31536000, includeSubDomains: true } })); app.use((req, res, next) => { res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()'); res.setHeader('Cache-Control', 'no-store'); next() }) // cabeçalhos de segurança (HSTS, nosniff, frame, etc.)
const authLogPaths = new Set(['/api/auth/login', '/api/auth/me', '/api/notifications'])
app.use((req, res, next) => {
  if (!authLogPaths.has(req.path)) return next()
  const startedAt = Date.now()
  res.on('finish', () => console.info(JSON.stringify({ event: 'auth_request', method: req.method, path: req.path, status: res.statusCode, durationMs: Date.now() - startedAt })))
  next()
})
app.use(cors({ origin: env.FRONTEND_URL, credentials: true })); app.use(globalLimiter); app.use(express.json({ limit: '300kb' })); app.use(cookieParser()); app.use(originGuard)
app.use('/uploads', express.static(env.UPLOAD_DIR, { dotfiles: 'deny', index: false, setHeaders: res => { res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'") } }))
app.get('/api/health', (req, res) => res.json({ ok: true })); app.use('/api', routes); app.use(notFound); app.use(errorHandler)
const server = app.listen(env.PORT, () => console.log(`API SYSTEM ATLAS na porta ${env.PORT}`))
server.headersTimeout = 15000; server.requestTimeout = 30000; server.keepAliveTimeout = 5000; server.maxHeadersCount = 50 // corta conexões lentas (ataque slowloris)
const stop = () => server.close(() => pool.end().then(() => process.exit(0))); process.on('SIGTERM', stop); process.on('SIGINT', stop)
