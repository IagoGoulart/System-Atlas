import { env } from '../config/env.js'
export const NICK_RE = /^[A-Za-z0-9._=?!@:,-]{1,30}$/
// Consulta a API pública do Habbo (host fixo, com limite de tempo). Retorna null se não achar ou falhar.
export async function getHabboUser(nick) {
  if (!NICK_RE.test(nick)) return null
  // registra no log do servidor POR QUE a consulta ao Habbo falhou
  const fail = reason => { console.warn(JSON.stringify({ event: 'habbo_api_failed', nick, reason: String(reason).slice(0, 120) })); return null }
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 5000)
  try { const r = await fetch(`${env.HABBO_API_BASE}/users?name=${encodeURIComponent(nick)}`, { signal: ctl.signal, headers: { accept: 'application/json' } })
    if (!r.ok) return fail(`http_${r.status}`); const d = await r.json(); if (!d || !d.uniqueId) return fail('resposta_sem_uniqueId')
    return { uniqueId: String(d.uniqueId), name: String(d.name), motto: String(d.motto || ''), online: !!d.online, lastAccessTime: d.lastAccessTime || null }
  } catch (e) { return fail(e.name === 'AbortError' ? 'tempo_esgotado' : `${e.name}: ${e.cause?.code ?? e.message}`) } finally { clearTimeout(t) }
}
