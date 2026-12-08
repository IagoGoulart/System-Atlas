import { z } from 'zod'
export class AppError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code } }
export const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
export const idParam = (req, k = 'id') => z.coerce.number().int().positive().parse(req.params[k])
export const like = s => s.replace(/[\\%_]/g, '\\$&')
export const uploadUrl = z.string().regex(/^\/uploads\/[a-f0-9]{32}\.(png|jpg|gif|webp)$/, 'Imagem inválida.')
