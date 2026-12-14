import { env } from '../config/env.js'
import { verifyProxyRequest } from '../utils/proxy-signature.js'

export const verifyClientIp = (req, res, next) => {
  if (req.path === '/health') return next()

  if (!env.ATLAS_PROXY_SECRET) {
    if (env.NODE_ENV !== 'production') return next()
    console.error(JSON.stringify({ event: 'signed_proxy_unconfigured' }))
    return res.status(503).json({ message: 'Serviço temporariamente indisponível.' })
  }

  const clientIp = verifyProxyRequest(req, env.ATLAS_PROXY_SECRET)
  if (!clientIp) {
    console.warn(JSON.stringify({
      event: 'untrusted_api_request',
      method: req.method,
      path: req.path
    }))
    return res.status(403).json({ message: 'Origem da requisição não confiável.' })
  }

  req.clientIp = clientIp
  next()
}
