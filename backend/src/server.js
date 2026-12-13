import express from 'express'; import helmet from 'helmet'; import cors from 'cors'; import cookieParser from 'cookie-parser'
import { env } from './config/env.js'; import { pool } from './config/database.js'; import routes from './routes/index.js'
import { globalLimiter, originGuard } from './middlewares/security.js'; import { shield } from './middlewares/shield.js'; import { errorHandler, notFound } from './middlewares/error.js'
const app = express(); app.disable('x-powered-by'); app.set('etag', false); app.set('trust proxy', env.TRUST_PROXY); app.use(shield) // primeiro de tudo: barra varreduras antes de gastar recursos
app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' }, hsts: { maxAge: 31536000, includeSubDomains: true } })); app.use((req, res, next) => { res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()'); res.setHeader('Cache-Control', 'no-store'); next() }) // cabeçalhos de segurança (HSTS, nosniff, frame, etc.)
const authLogPaths = new Set(['/api/auth/login', '/api/auth/me', '/api/notifications'])
app.use((req, res, next) => {
  if (!authLogPaths.has(req.path)) return next()
  const startedAt = Date.now()
  const forwardedFor = req.get('x-forwarded-for')
  const forwardedForEntries = forwardedFor ? forwardedFor.split(',').filter(value => value.trim()).length : 0
  res.on('finish', () => console.info(JSON.stringify({
    event: 'auth_request',
    method: req.method,
    path: req.path,
    status: res.statusCode,
    durationMs: Date.now() - startedAt,
    trustProxy: env.TRUST_PROXY,
    forwardedForEntries,
    trustedIpChainEntries: req.ips.length,
    resolvedIpDiffersFromSocket: req.ip !== req.socket.remoteAddress
  })))
  next()
})
app.use(cors({ origin: env.FRONTEND_URL, credentials: true })); app.use(globalLimiter); app.use(express.json({ limit: '300kb' })); app.use(cookieParser()); app.use(originGuard)
app.use('/uploads', express.static(env.UPLOAD_DIR, { dotfiles: 'deny', index: false, setHeaders: res => { res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'") } }))
app.get('/api/health', (req, res) => res.json({ ok: true })); app.use('/api', routes); app.use(notFound); app.use(errorHandler)
const server = app.listen(env.PORT, () => console.log(`API SYSTEM ATLAS na porta ${env.PORT}`))
server.headersTimeout = 15000; server.requestTimeout = 30000; server.keepAliveTimeout = 5000; server.maxHeadersCount = 50 // corta conexões lentas (ataque slowloris)
if (!env.VPN_CHECK_URL) console.info('VPN_CHECK_URL não configurada; status de VPN/proxy ficará como não verificado.')
const purgeExpiredAccessLogs = async () => {
  try {
    const { rowCount: deletedLogs } = await pool.query("delete from access_logs where created_at < now() - interval '90 days'")
    const { rowCount: clearedLastLoginIps } = await pool.query("update users set last_login_ip=null where last_login_ip is not null and last_login_at < now() - interval '90 days'")
    if (deletedLogs || clearedLastLoginIps) console.info(JSON.stringify({ event: 'access_log_retention', deletedLogs, clearedLastLoginIps }))
  } catch (error) {
    console.error(JSON.stringify({ event: 'access_log_retention_failed', message: error.message }))
  }
}
void purgeExpiredAccessLogs()
const accessLogRetentionTimer = setInterval(() => { void purgeExpiredAccessLogs() }, 24 * 60 * 60 * 1000)
accessLogRetentionTimer.unref()
const stop = () => { clearInterval(accessLogRetentionTimer); server.close(() => pool.end().then(() => process.exit(0))) }; process.on('SIGTERM', stop); process.on('SIGINT', stop)
