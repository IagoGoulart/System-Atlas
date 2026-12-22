import { wrap, AppError } from '../utils/http.js'; import { media } from '../services/media.js'; import { audit } from '../utils/log.js'
// POST /api/uploads (campo "file"): valida o conteúdo, envia ao Cloudinary e registra em media_files.
// Resposta: { url, publicId }. O frontend usa `url`; ela é gravada nos registros (publicações, documentos, banners...) ao salvar.
export const upload = wrap(async (req, res) => {
  if (!req.file) throw new AppError(400, 'Envie uma imagem.')
  const saved = await media.upload({ buffer: req.file.buffer, userId: req.user?.id })
  res.status(201).json({ url: saved.url, publicId: saved.publicId }) // responde já: a auditoria não precisa atrasar o usuário
  audit(null, { req, type: 'Upload', action: 'Enviou imagem', target: saved.publicId }).catch(e => console.error(JSON.stringify({ event: 'upload_audit_failed', message: e.message })))
})
