import fs from 'node:fs/promises'; import crypto from 'node:crypto'; import path from 'node:path'; import { env } from '../config/env.js'; import { AppError, wrap } from '../utils/http.js'
// Detecta o tipo pelo CONTEÚDO do arquivo (não pelo nome nem pelo tipo informado pelo navegador).
const SIG = [['png', [0x89, 0x50, 0x4e, 0x47]], ['jpg', [0xff, 0xd8, 0xff]], ['gif', [0x47, 0x49, 0x46, 0x38]]]
const detect = b => { for (const [e, s] of SIG) if (s.every((x, i) => b[i] === x)) return e; if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return 'webp'; return null }
export const upload = wrap(async (req, res) => {
  if (!req.file) throw new AppError(400, 'Envie uma imagem.'); const ext = detect(req.file.buffer); if (!ext) throw new AppError(400, 'Formato não permitido. Use PNG, JPG, GIF ou WEBP.')
  const name = crypto.randomBytes(16).toString('hex') + '.' + ext; await fs.mkdir(env.UPLOAD_DIR, { recursive: true }); await fs.writeFile(path.join(env.UPLOAD_DIR, name), req.file.buffer, { flag: 'wx' })
  res.status(201).json({ url: '/uploads/' + name })
})
