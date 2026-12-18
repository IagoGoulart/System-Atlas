import { env } from '../config/env.js'
// Opcional. Só consulta se VPN_CHECK_URL estiver no .env (URL confiável, definida por você, nunca vinda do usuário).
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
    const result = d?.vpn ?? d?.proxy ?? d?.is_vpn
    if (typeof result !== 'boolean') {
      console.warn(JSON.stringify({ event: 'vpn_check_unavailable', reason: 'invalid_response' }))
      return null
    }
    return result
  } catch (error) {
    console.warn(JSON.stringify({ event: 'vpn_check_unavailable', message: error.message }))
    return null
  } finally {
    clearTimeout(t)
  }
}
