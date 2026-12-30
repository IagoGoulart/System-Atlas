import { env } from '../config/env.js'
// Opcional. Só consulta se VPN_CHECK_URL estiver no .env (URL confiável, definida por você, nunca vinda do usuário).

// Lê a resposta da API. Devolve true/false, ou null se não der para saber.
// proxycheck.io v3: { status, "<ip>": { detections: { vpn, proxy, tor, anonymous, ... } } }
export function parseVpnResponse(d, ip) {
  if (!d || d.status === 'denied' || d.status === 'error') return null
  const entry = d[ip] ?? Object.values(d).find(v => v && typeof v === 'object' && v.detections) ?? d
  if (entry.detections) {
    const flags = ['vpn', 'proxy', 'tor', 'anonymous'].map(k => entry.detections[k]).filter(v => typeof v === 'boolean')
    return flags.length ? flags.includes(true) : null
  }
  const simple = d.vpn ?? d.proxy ?? d.is_vpn // outras APIs, com o campo na raiz
  return typeof simple === 'boolean' ? simple : null
}

export async function checkVpn(ip) {
  if (!env.VPN_CHECK_URL || !ip) return null
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 4000)
  try {
    const r = await fetch(env.VPN_CHECK_URL.replace('{ip}', encodeURIComponent(ip)), { signal: ctl.signal })
    if (!r.ok) {
      console.warn(JSON.stringify({ event: 'vpn_check_unavailable', status: r.status }))
      return null
    }
    const d = await r.json()
    const result = parseVpnResponse(d, ip)
    if (result === null) console.warn(JSON.stringify({ event: 'vpn_check_unavailable', reason: 'invalid_response', apiStatus: d?.status, apiMessage: d?.message }))
    return result
  } catch (error) {
    console.warn(JSON.stringify({ event: 'vpn_check_unavailable', message: error.message }))
    return null
  } finally {
    clearTimeout(t)
  }
}
