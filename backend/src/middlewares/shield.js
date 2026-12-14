import { env } from '../config/env.js'
// Escudo contra varreduras e ferramentas de linha de comando (sqlmap, nikto, ffuf, curl em laço, etc.).
// SHIELD=on bloqueia | log só registra | off desliga. Padrão: "on" em produção e "log" no seu computador.
export const MODE = env.SHIELD ?? (env.NODE_ENV === 'production' ? 'on' : 'log')
const WINDOW = 10 * 60e3, LIMIT = 20, BAN = 30 * 60e3; const hits = new Map()
const BAD_UA = /(sqlmap|nikto|nmap|masscan|dirbuster|gobuster|wfuzz|ffuf|hydra|zgrab|nuclei|acunetix|nessus|openvas|havij|w3af|metasploit|netsparker|appscan|wpscan|feroxbuster|dirb\b)/i
const BAD_PATH = /((^|\/)\.\.(\/|\\|$)|%2e%2e|%00|\/\.(env|git|svn|hg|ht|ds_store|aws|ssh)|wp-(admin|login|content|includes|json)|xmlrpc|phpmyadmin|phpinfo|pma\/|\/cgi-bin|\/etc\/(passwd|shadow)|\/proc\/self|boot\.ini|\/vendor\/|\/node_modules|\/actuator|\/server-status|\/solr\/|\.(php|asp|aspx|jsp|cgi|sh|bak|sql|swp)(\?|$)|\/shell|eval-stdin)/i
const BAD_QS = /(union(\s|\+)+select|(\s|\+)or(\s|\+)+1=1|sleep\(|benchmark\(|<script|javascript:|\$\{jndi|;\s*(cat|ls|wget|curl|bash|sh)\b|\|\s*(cat|ls|id|whoami)\b|information_schema)/i
const priv = ip => /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|::ffff:127\.|::ffff:10\.|::ffff:192\.168\.|fc|fd)/i.test(ip || '') // IP interno = provavelmente o proxy: nunca banir
const clientIp = req => req.clientIp || req.ip || '?'
export function strike(req, w = 1) {
  if (MODE === 'off') return; const ip = clientIp(req); const now = Date.now(); let e = hits.get(ip); if (!e || now - e.t > WINDOW) e = { n: 0, t: now, until: 0 }; e.n += w
  if (e.n >= LIMIT && MODE === 'on' && !priv(ip)) e.until = now + BAN; hits.set(ip, e); if (hits.size > 20000) hits.clear()
  if (w >= 5 || e.until) console.warn(JSON.stringify({ evento: 'shield', ip, peso: w, total: e.n, bloqueado: !!e.until, rota: `${req.method} ${String(req.originalUrl).slice(0, 80)}` }))
}
setInterval(() => { const n = Date.now(); for (const [ip, e] of hits) if (n - e.t > WINDOW && e.until < n) hits.delete(ip) }, 600e3).unref()
export const shield = (req, res, next) => {
  const e = hits.get(clientIp(req)); if (MODE === 'on' && e && e.until > Date.now()) { res.set('Retry-After', String(Math.ceil((e.until - Date.now()) / 1000))); return res.status(429).json({ message: 'Acesso temporariamente bloqueado.' }) }
  if (['TRACE', 'TRACK', 'CONNECT'].includes(req.method)) return res.status(405).json({ message: 'Método não permitido.' })
  if (req.originalUrl.length > 2048) return res.status(414).json({ message: 'Endereço muito longo.' })
  if (BAD_UA.test(req.get('user-agent') || '')) { strike(req, LIMIT); if (MODE === 'on') return res.status(403).json({ message: 'Acesso negado.' }) }
  let qs = ''; try { qs = decodeURIComponent(req.originalUrl.split('?').slice(1).join('?')) } catch { strike(req, 5); if (MODE === 'on') return res.status(400).json({ message: 'Requisição inválida.' }) }
  if (BAD_PATH.test(req.originalUrl) || BAD_QS.test(qs)) { strike(req, 10); if (MODE === 'on') return res.status(404).json({ message: 'Rota não encontrada.' }) } // responde como se não existisse
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && Number(req.get('content-length') || 0) > 0 && !req.is('application/json') && !req.is('multipart/form-data')) return res.status(415).json({ message: 'Tipo de conteúdo não aceito.' })
  next()
}
