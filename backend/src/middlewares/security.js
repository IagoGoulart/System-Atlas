import rateLimit from 'express-rate-limit'; import { env } from '../config/env.js'
const msg = { message: 'Muitas requisições. Aguarde um pouco e tente de novo.' }
const clientIpKey = req => req.clientIp || req.ip
export const globalLimiter = rateLimit({ windowMs: 15 * 60e3, limit: 600, standardHeaders: true, legacyHeaders: false, message: msg, keyGenerator: clientIpKey })
// Login: bem mais apertado (só conta tentativas que falham)
export const loginLimiter = rateLimit({ windowMs: 15 * 60e3, limit: 10, skipSuccessfulRequests: true, standardHeaders: true, legacyHeaders: false, message: msg, keyGenerator: clientIpKey })
export const authLimiter = rateLimit({ windowMs: 15 * 60e3, limit: 25, standardHeaders: true, legacyHeaders: false, message: msg, keyGenerator: clientIpKey })
// Defesa contra CSRF: em qualquer requisição que altera dados, a origem precisa ser exatamente o front. (O cookie também é SameSite=Strict.)
export const originGuard = (req, res, next) => { if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next(); if (req.get('origin') !== env.FRONTEND_URL) return res.status(403).json({ message: 'Origem não permitida.' }); next() }
