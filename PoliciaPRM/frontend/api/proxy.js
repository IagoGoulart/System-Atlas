import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'

export const config = {
  api: {
    bodyParser: false,
  },
}

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
])

function extractClientIp(req) {
  const forwarded = req.headers['x-forwarded-for']
  const candidates = [
    ...(typeof forwarded === 'string' ? forwarded.split(',').map(s => s.trim()) : []),
    req.headers['x-real-ip'],
    req.socket?.remoteAddress,
  ].filter(Boolean)

  for (const raw of candidates) {
    const clean = raw.startsWith('::ffff:') ? raw.slice(7) : raw
    if (isIP(clean) !== 0) return clean
  }
  return '127.0.0.1'
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', chunk => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

export default async function handler(req, res) {
  const backendBase = (process.env.BACKEND_URL || process.env.API_URL || 'https://system-atlas-900m.onrender.com').replace(/\/$/, '')
  const secret = process.env.ATLAS_PROXY_SECRET

  if (!secret) {
    return res.status(503).json({ message: 'Serviço temporariamente indisponível.' })
  }

  // Garante o caminho exato (/api/...) esperado por req.originalUrl no Express
  const rawUrl = req.url || '/api'
  const apiPath = rawUrl.startsWith('/api') ? rawUrl : `/api${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`

  const method = (req.method || 'GET').toUpperCase()
  const timestamp = String(Math.floor(Date.now() / 1000))
  const clientIp = extractClientIp(req)

  const signature = createHmac('sha256', secret)
    .update(`${timestamp}\n${method}\n${apiPath}\n${clientIp}`)
    .digest('hex')

  const headers = {}
  for (const [key, value] of Object.entries(req.headers)) {
    const lower = key.toLowerCase()
    if (HOP_BY_HOP_HEADERS.has(lower) || lower.startsWith('x-atlas-') || lower.startsWith('x-vercel-')) continue
    if (value !== undefined) {
      headers[key] = Array.isArray(value) ? value.join(', ') : value
    }
  }

  headers['x-atlas-client-ip'] = clientIp
  headers['x-atlas-timestamp'] = timestamp
  headers['x-atlas-signature'] = signature

  try {
    const hasBody = method !== 'GET' && method !== 'HEAD'
    const body = hasBody ? await readRawBody(req) : undefined

    const upstream = await fetch(`${backendBase}${apiPath}`, {
      method,
      headers,
      body: body && body.length > 0 ? body : undefined,
      redirect: 'manual',
    })

    // Repassa múltiplos headers Set-Cookie intactos para o navegador
    const setCookies = typeof upstream.headers.getSetCookie === 'function'
      ? upstream.headers.getSetCookie()
      : []

    upstream.headers.forEach((value, key) => {
      const lower = key.toLowerCase()
      if (HOP_BY_HOP_HEADERS.has(lower) || lower === 'set-cookie' || lower === 'content-encoding') return
      res.setHeader(key, value)
    })

    if (setCookies.length > 0) {
      res.setHeader('Set-Cookie', setCookies)
    }

    const arrayBuffer = await upstream.arrayBuffer()
    res.status(upstream.status).send(Buffer.from(arrayBuffer))
  } catch {
    res.status(503).json({ message: 'Serviço temporariamente indisponível.' })
  }
}