import rateLimit from 'express-rate-limit'; import { env } from '../config/env.js'
const msg = { message: 'Muitas requisições. Aguarde um pouco e tente de novo.' }
// Chave dos limitadores = IP verificado pelo proxy (req.clientIp). IPv6 é agrupado por /64 (um usuário recebe um bloco inteiro,
// então sem isso bastaria trocar o final do endereço para fugir do limite). IPv4 mapeado em IPv6 vira IPv4 comum.
export function ipKey(ip) {
  if (!ip) return 'sem-ip'; let a = String(ip).split('%')[0].toLowerCase()
  const mapped = a.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/); if (mapped) return mapped[1]
  if (!a.includes(':')) return a
  const [head, tail = null] = a.split('::'); const h = head ? head.split(':') : []; const t = tail === null ? [] : tail ? tail.split(':') : []
  const groups = tail === null ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t]
  return groups.slice(0, 4).map(g => (g || '0').replace(/^0+(?=.)/, '')).join(':') + '::/64'
}
const clientIpKey = req => ipKey(req.clientIp || req.ip)
export const RATE = { globalPerWindow: 1000, loginFailuresPerWindow: 10, authPerWindow: 25, uploadsPerWindow: 40, windowMs: 15 * 60e3 }
// Limite geral por IP. Dimensionado para ~60 usuários simultâneos: cada pessoa tem o próprio contador (por IP), com folga para
// o polling de notificações (1/min) e várias telas abertas; só quem divide o mesmo IP (rede compartilhada) divide o contador.
export const globalLimiter = rateLimit({ windowMs: RATE.windowMs, limit: RATE.globalPerWindow, standardHeaders: true, legacyHeaders: false, message: msg, keyGenerator: clientIpKey, skip: req => req.path === '/api/health' })
// Login: bem mais apertado (só conta tentativas que falham)
export const loginLimiter = rateLimit({ windowMs: RATE.windowMs, limit: RATE.loginFailuresPerWindow, skipSuccessfulRequests: true, standardHeaders: true, legacyHeaders: false, message: msg, keyGenerator: clientIpKey })
export const authLimiter = rateLimit({ windowMs: RATE.windowMs, limit: RATE.authPerWindow, standardHeaders: true, legacyHeaders: false, message: msg, keyGenerator: clientIpKey })
// Envio de imagens (consome cota do Cloudinary): por USUÁRIO logado, não por IP. Precisa vir depois do `authenticate`.
export const uploadLimiter = rateLimit({ windowMs: RATE.windowMs, limit: RATE.uploadsPerWindow, standardHeaders: true, legacyHeaders: false, message: { message: 'Muitos envios de imagem. Aguarde um pouco e tente de novo.' }, keyGenerator: req => `u${req.user?.id ?? ipKey(req.clientIp || req.ip)}` })
// Pré-visualização do editor HTML (só sanitiza, não grava): por usuário, janela curta, com folga para quem digita (o front espera ~0,5 s entre chamadas).
export const previewLimiter = rateLimit({ windowMs: 60e3, limit: 90, standardHeaders: true, legacyHeaders: false, message: { message: 'Muitas pré-visualizações. Aguarde alguns segundos.' }, keyGenerator: req => `u${req.user?.id ?? ipKey(req.clientIp || req.ip)}` })
// Defesa contra CSRF: em qualquer requisição que altera dados, a origem precisa ser exatamente o front. (O cookie também é SameSite=Strict.)
export const originGuard = (req, res, next) => { if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next(); if (req.get('origin') !== env.FRONTEND_URL) return res.status(403).json({ message: 'Origem não permitida.' }); next() }
