import { env } from '../config/env.js'
export const NICK_RE = /^[A-Za-z0-9._=?!@:,-]{1,30}$/
// Consulta a API pública do Habbo (host fixo, com limite de tempo). Retorna null se não achar ou falhar.
export async function getHabboUser(nick) {
  if (!NICK_RE.test(nick)) return null
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 5000)
  try { const r = await fetch(`${env.HABBO_API_BASE}/users?name=${encodeURIComponent(nick)}`, { signal: ctl.signal, headers: { accept: 'application/json' } })
    if (!r.ok) return null; const d = await r.json(); if (!d || !d.uniqueId) return null
    return { uniqueId: String(d.uniqueId), name: String(d.name), motto: String(d.motto || ''), online: !!d.online, lastAccessTime: d.lastAccessTime || null }
  } catch { return null } finally { clearTimeout(t) }
}
