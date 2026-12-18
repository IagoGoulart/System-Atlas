import { AppError } from '../utils/http.js'; import { strike } from './shield.js'
export const notFound = (req, res) => { strike(req, 1); return res.status(404).json({ message: 'Rota não encontrada.' }) }
export function errorHandler(err, req, res, next) { // nunca devolve detalhes internos ao cliente
  if (err instanceof AppError) return res.status(err.status).json({ message: err.message, code: err.code })
  if (err.name === 'ZodError' || Array.isArray(err.issues)) return res.status(400).json({ message: err.issues[0]?.message || 'Dados inválidos.' })
  if (err.code === '23505') return res.status(409).json({ message: 'Já existe um registro com esses dados.' })
  if (err.code === '23503') return res.status(409).json({ message: 'Este registro está em uso e não pode ser alterado.' })
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'Imagem muito grande (máximo 3 MB).' })
  if (err.name === 'MulterError') return res.status(400).json({ message: 'Envio inválido. Envie uma única imagem no campo "file".' })
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'Conteúdo grande demais.' })
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Requisição inválida.' })
  console.error(err); res.status(500).json({ message: 'Erro interno. Tente novamente.' })
}
