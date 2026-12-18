import { env } from '../config/env.js'
import { hasProxySignatureHeaders, verifyProxyRequest } from '../utils/proxy-signature.js'

// Política de identificação do IP do cliente (montado em /api):
// - Produção: SÓ vale o IP assinado pelo proxy da Vercel. Sem assinatura válida => 403. Sem segredo configurado => 503.
//   Exceção explícita: GET/HEAD /api/health (health check do Render, não carrega dados).
// - Desenvolvimento/teste: sem segredo, o IP é o do socket (req.ip). Com segredo, requisições SEM cabeçalhos de assinatura
//   também usam o socket (chamada direta local); se houver cabeçalhos de assinatura, eles precisam ser válidos.
// Nenhum cabeçalho de IP enviado pelo navegador (X-Forwarded-For, X-Real-IP, etc.) é lido aqui.
// Resultado: req.clientIp é a única fonte de IP para rate limit, shield, logs de acesso e verificação de VPN.
export function createVerifyClientIp({ secret, production, verify = verifyProxyRequest, logger = console } = {}) {
  return (req, res, next) => {
    if (req.path === '/health' && (req.method === 'GET' || req.method === 'HEAD')) return next()

    if (!secret) {
      if (!production) { req.clientIp = req.ip; req.clientIpVerified = false; return next() }
      logger.error(JSON.stringify({ event: 'signed_proxy_unconfigured' }))
      return res.status(503).json({ message: 'Serviço temporariamente indisponível.' })
    }

    if (!production && !hasProxySignatureHeaders(req)) { req.clientIp = req.ip; req.clientIpVerified = false; return next() }

    const clientIp = verify(req, secret)
    if (!clientIp) {
      logger.warn(JSON.stringify({ event: 'untrusted_api_request', reason: hasProxySignatureHeaders(req) ? 'invalid_or_expired_signature' : 'missing_signature', method: req.method, path: req.path }))
      return res.status(403).json({ message: 'Origem da requisição não confiável.' })
    }

    req.clientIp = clientIp
    req.clientIpVerified = true
    next()
  }
}

export const verifyClientIp = createVerifyClientIp({ secret: env.ATLAS_PROXY_SECRET, production: env.NODE_ENV === 'production' })
