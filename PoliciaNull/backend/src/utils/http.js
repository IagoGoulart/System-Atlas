import { z } from 'zod'; import { mediaUrls } from './media-url.js'
export class AppError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code } }
export const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
export const idParam = (req, k = 'id') => z.coerce.number().int().positive().parse(req.params[k])
export const like = s => s.replace(/[\\%_]/g, '\\$&')
// Formato aceito: URL do Cloudinary da nossa conta/pasta ou caminho legado /uploads/<hex>. A conferência de que o arquivo foi enviado por este sistema é feita em media.resolve().
export const uploadUrl = z.string().max(500).refine(mediaUrls.isImageUrl, 'Imagem inválida.')
