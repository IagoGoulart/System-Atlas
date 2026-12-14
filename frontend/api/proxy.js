import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'
import https from 'node:https'

const API_HOST = 'system-atlas-api.onrender.com'
const ROUTE_QUERY_PARAM = '__atlas_path'
const SECRET_PATTERN = /^[a-f\d]{64}$/i
const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade'
])

function unavailable(res, reason) {
  console.error(JSON.stringify({ event: 'api_proxy_unavailable', reason }))
  res.statusCode = 503
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.end(JSON.stringify({ message: 'Serviço temporariamente indisponível.' }))
}

function getUpstreamPath(req) {
  if (typeof req.url !== 'string') return null

  const requestUrl = new URL(req.url, 'https://vercel.local')
  const routeValues = requestUrl.searchParams.getAll(ROUTE_QUERY_PARAM)
  if (routeValues.length !== 1) return null

  const route = routeValues[0]
  const segments = route.split('/')
  if (
    !route ||
    route.startsWith('/') ||
    segments.some(segment => !segment || segment === '.' || segment === '..')
  ) {
    return null
  }

  requestUrl.searchParams.delete(ROUTE_QUERY_PARAM)
  const query = requestUrl.searchParams.toString()
  const encodedRoute = segments.map(segment => encodeURIComponent(segment)).join('/')
  return `/api/${encodedRoute}${query ? `?${query}` : ''}`
}

export default function handler(req, res) {
  const secret = process.env.ATLAS_PROXY_SECRET
  const ip = req.headers['x-real-ip']
  const path = getUpstreamPath(req)
  if (!secret || !SECRET_PATTERN.test(secret)) return unavailable(res, 'proxy_secret_unconfigured')
  if (typeof ip !== 'string' || isIP(ip) === 0) return unavailable(res, 'client_ip_unavailable')
  if (!path) return unavailable(res, 'invalid_api_path')

  const timestamp = String(Math.floor(Date.now() / 1000))
  const signature = createHmac('sha256', secret)
    .update(`${timestamp}\n${req.method}\n${path}\n${ip}`)
    .digest('hex')

  const headers = {}
  for (const [name, value] of Object.entries(req.headers)) {
    if (
      value !== undefined &&
      !HOP_BY_HOP_HEADERS.has(name) &&
      !['host', 'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-port', 'x-forwarded-proto', 'x-real-ip', 'cf-connecting-ip'].includes(name)
    ) {
      headers[name] = value
    }
  }
  headers.host = API_HOST
  headers['x-atlas-client-ip'] = ip
  headers['x-atlas-timestamp'] = timestamp
  headers['x-atlas-signature'] = signature

  const upstream = https.request({
    hostname: API_HOST,
    method: req.method,
    path,
    headers
  }, response => {
    res.statusCode = response.statusCode || 502
    for (const [name, value] of Object.entries(response.headers)) {
      if (value !== undefined && !HOP_BY_HOP_HEADERS.has(name)) res.setHeader(name, value)
    }
    response.pipe(res)
  })

  upstream.on('error', error => {
    console.error(JSON.stringify({ event: 'api_proxy_failed', message: error.message }))
    if (res.headersSent) {
      res.destroy()
      return
    }
    res.statusCode = 502
    res.setHeader('content-type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ message: 'Não foi possível conectar à API.' }))
  })

  req.on('aborted', () => upstream.destroy())
  res.on('close', () => {
    if (!res.writableEnded) upstream.destroy()
  })
  req.pipe(upstream)
}
