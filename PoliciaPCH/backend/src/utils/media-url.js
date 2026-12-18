import { env } from '../config/env.js'
// Reconhecimento dos endereços de imagem aceitos pelo sistema. Funções puras: sem rede e sem banco.
// 1) Cloudinary (atual):  https://res.cloudinary.com/<cloud>/image/upload/v123/<pasta>/<32 hex>.<ext>
// 2) Legado (disco local): /uploads/<32 hex>.<ext>   (continuam funcionando até serem migrados com `npm run media:migrate`)
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export const EXTS = 'png|jpg|gif|webp'
export const LEGACY_URL_RE = new RegExp(`^/uploads/[a-f0-9]{32}\\.(?:${EXTS})$`)

export function createMediaUrls({ cloudName, folder }) {
  const idPart = `${esc(folder)}/[a-f0-9]{32}`
  const base = cloudName ? `https://res\\.cloudinary\\.com/${esc(cloudName)}/image/upload/(?:v\\d+/)?` : null
  const urlRe = base && new RegExp(`^${base}(${idPart})\\.(?:${EXTS})$`)
  const inlineSource = base && `${base}(${idPart})\\.(?:${EXTS})`
  const idRe = new RegExp(`^${idPart}$`)
  const isLegacyUrl = u => typeof u === 'string' && LEGACY_URL_RE.test(u)
  const publicIdFromUrl = u => { const m = typeof u === 'string' && urlRe ? urlRe.exec(u) : null; return m ? m[1] : null }
  return {
    isLegacyUrl, publicIdFromUrl,
    isImageUrl: u => isLegacyUrl(u) || publicIdFromUrl(u) !== null,
    // public_ids do Cloudinary que aparecem como <img src> dentro de um HTML (publicações, documentos, scripts)
    publicIdsInHtml: html => inlineSource ? [...new Set([...String(html || '').matchAll(new RegExp(inlineSource, 'g'))].map(m => m[1]))] : [],
    // Só public_ids da NOSSA pasta podem ser apagados no Cloudinary (trava de segurança contra dados corrompidos)
    isOwnPublicId: id => typeof id === 'string' && idRe.test(id)
  }
}
export const mediaUrls = createMediaUrls({ cloudName: env.CLOUDINARY_CLOUD_NAME, folder: env.CLOUDINARY_FOLDER })
