import { env } from '../config/env.js'
// Escudo contra varreduras e ferramentas de linha de comando (sqlmap, nikto, ffuf, curl em laço, etc.).
// SHIELD=on bloqueia | log só registra | off desliga. Padrão: "on" em produção e "log" no seu computador.
export const MODE = env.SHIELD ?? (env.NODE_ENV === 'production' ? 'on' : 'log')
const WINDOW = 10 * 60e3, LIMIT = 20, BAN = 30 * 60e3
export const BAD_UA = /(sqlmap|nikto|nmap|masscan|dirbuster|gobuster|wfuzz|ffuf|hydra|zgrab|nuclei|acunetix|nessus|openvas|havij|w3af|metasploit|netsparker|appscan|wpscan|feroxbuster|dirb\b)/i
// Caminho (sem a query): travessia de diretório, arquivos sensíveis e painéis de outros sistemas.
export const BAD_PATH = /((^|\/)\.\.(\/|\\|$)|%2e%2e|%00|\/\.(env|git|svn|hg|ht|ds_store|aws|ssh)|wp-(admin|login|content|includes|json)|xmlrpc|phpmyadmin|phpinfo|pma\/|\/cgi-bin|\/etc\/(passwd|shadow)|\/proc\/self|boot\.ini|\/vendor\/|\/node_modules|\/actuator|\/server-status|\/solr\/|\/shell(\.|\/|$)|eval-stdin)/i
// Extensões de scripts/backups. Só vale FORA de /api: lá o último trecho do caminho pode ser um nickname (ex.: /api/users/fulano.sh).
export const BAD_EXT = /\.(php|asp|aspx|jsp|cgi|sh|bak|sql|swp)$/i
export const BAD_QS = /(union(\s|\+)+select|(\s|\+)or(\s|\+)+1=1|sleep\(|benchmark\(|<script|javascript:|\$\{jndi|;\s*(cat|ls|wget|curl|bash|sh)\b|\|\s*(cat|ls|id|whoami)\b|information_schema)/i
const priv = ip => /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|::ffff:127\.|::ffff:10\.|::ffff:192\.168\.|fc|fd)/i.test(ip || '') // IP interno = provavelmente o proxy: nunca banir
// Só contamos/banimos IPs conhecidos: o verificado pelo proxy (req.clientIp). Rotas fora de /api (ex.: /uploads) chegam
// pela Vercel sem IP verificável; banir o IP do socket bloquearia a Vercel inteira, então ali só valem as regras de caminho/UA.
const clientIp = req => req.clientIp || null

export function createShield({ mode = MODE, now = () => Date.now(), logger = console } = {}) {
  const hits = new Map()
  function strike(req, w = 1) {
    if (mode === 'off') return
    const ip = clientIp(req); const rota = `${req.method} ${String(req.originalUrl).split('?')[0].slice(0, 80)}`
    if (!ip) { if (w >= 5) logger.warn(JSON.stringify({ evento: 'shield', ip: null, peso: w, rota })); return }
    const t = now(); let e = hits.get(ip); if (!e || t - e.t > WINDOW) e = { n: 0, t, until: 0 }; e.n += w
    if (e.n >= LIMIT && mode === 'on' && !priv(ip)) e.until = t + BAN; hits.set(ip, e); if (hits.size > 20000) hits.clear()
    if (w >= 5 || e.until) logger.warn(JSON.stringify({ evento: 'shield', ip, peso: w, total: e.n, bloqueado: !!e.until, rota }))
  }
  const sweep = () => { const n = now(); for (const [ip, e] of hits) if (n - e.t > WINDOW && e.until < n) hits.delete(ip) }
  const shield = (req, res, next) => {
    const ip = clientIp(req); const e = ip ? hits.get(ip) : null
    if (mode === 'on' && e && e.until > now()) { res.set('Retry-After', String(Math.ceil((e.until - now()) / 1000))); return res.status(429).json({ message: 'Acesso temporariamente bloqueado.' }) }
    if (['TRACE', 'TRACK', 'CONNECT'].includes(req.method)) return res.status(405).json({ message: 'Método não permitido.' })
    const url = String(req.originalUrl || ''); if (url.length > 2048) return res.status(414).json({ message: 'Endereço muito longo.' })
    if (BAD_UA.test(req.get('user-agent') || '')) { strike(req, LIMIT); if (mode === 'on') return res.status(403).json({ message: 'Acesso negado.' }) }
    const [pathname, ...rest] = url.split('?'); let qs = ''; try { qs = decodeURIComponent(rest.join('?')) } catch { strike(req, 5); if (mode === 'on') return res.status(400).json({ message: 'Requisição inválida.' }) }
    if (BAD_PATH.test(pathname) || (!pathname.startsWith('/api/') && BAD_EXT.test(pathname)) || BAD_QS.test(qs)) { strike(req, 10); if (mode === 'on') return res.status(404).json({ message: 'Rota não encontrada.' }) } // responde como se não existisse
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && Number(req.get('content-length') || 0) > 0 && !req.is('application/json') && !req.is('multipart/form-data')) return res.status(415).json({ message: 'Tipo de conteúdo não aceito.' })
    next()
  }
  return { shield, strike, sweep, hits }
}

const instance = createShield()
export const { shield, strike } = instance
setInterval(instance.sweep, 600e3).unref()
