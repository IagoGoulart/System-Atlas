import sanitizeHtml from 'sanitize-html'; import { mediaUrls } from './media-url.js'
// Todo HTML vindo do editor passa por aqui antes de ir ao banco (proteção contra XSS).
export const clean = html => sanitizeHtml(html || '', { allowedTags: ['p', 'h2', 'h3', 'strong', 'em', 'u', 'ul', 'ol', 'li', 'a', 'img', 'br', 'blockquote', 'span'],
  allowedAttributes: { a: ['href', 'target', 'rel'], img: ['src', 'alt'], span: ['style'] }, allowedStyles: { span: { color: [/^#[0-9a-f]{6}$/i, /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i] } }, allowedSchemes: ['http', 'https'], allowProtocolRelative: false, exclusiveFilter: f => f.tag === 'img' && !mediaUrls.isImageUrl(f.attribs.src || ''), allowedClasses: { img: ['img-left', 'img-right', 'img-center', 'img-sm', 'img-md', 'img-lg'] },
  transformTags: { div: sanitizeHtml.simpleTransform('p'), a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer', target: '_blank' }) } })

// ===== Editor HTML (Avançado) — só para Documentos e Scripts =====
// `clean` (acima) continua sendo o sanitizador do editor visual e das publicações, sem nenhuma alteração.
// Aqui a whitelist é maior (títulos, tabelas, código...), mas continua fechada: nada de script, iframe, object, embed, form,
// eventos inline, URLs javascript:/data:, id, name ou classes que não sejam as do próprio documento (isso isola o conteúdo da interface).
export const DOC_CLASSES = ['img-left', 'img-right', 'img-center', 'img-sm', 'img-md', 'img-lg', 'doc-callout', 'doc-info', 'doc-warn', 'doc-danger', 'doc-success', 'doc-muted', 'doc-center', 'doc-right', 'doc-lead']
const COLOR = [/^#[0-9a-f]{3}$/i, /^#[0-9a-f]{6}$/i, /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i]
const ADV_TAGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'strong', 'b', 'em', 'i', 'u', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'div', 'span', 'blockquote', 'hr', 'img', 'a', 'pre', 'code']
export const cleanAdvanced = html => sanitizeHtml(html || '', {
  allowedTags: ADV_TAGS,
  allowedAttributes: { a: ['href', 'target', 'rel'], img: ['src', 'alt'], td: ['colspan', 'rowspan', 'style'], th: ['colspan', 'rowspan', 'style'], '*': ['style', 'class'] },
  // Só estes estilos inline, e só com valores fechados. Nada de position, width/height, background, display, z-index, url()...
  allowedStyles: { '*': { color: COLOR, 'text-align': [/^(left|right|center|justify)$/], 'font-weight': [/^(normal|bold|[1-9]00)$/], 'font-style': [/^(normal|italic)$/], 'text-decoration': [/^(none|underline|line-through)$/] } },
  allowedClasses: { '*': DOC_CLASSES },
  allowedSchemes: ['http', 'https'], allowProtocolRelative: false,
  exclusiveFilter: f => f.tag === 'img' && !mediaUrls.isImageUrl(f.attribs.src || ''), // imagem só se for upload do próprio sistema
  transformTags: { a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer', target: '_blank' }) } })
// Escolhe o sanitizador pelo editor usado. Qualquer valor desconhecido cai no visual (o comportamento de sempre).
export const cleanFor = editor => editor === 'html' ? cleanAdvanced : clean
