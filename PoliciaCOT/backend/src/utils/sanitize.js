import sanitizeHtml from 'sanitize-html'; import { mediaUrls } from './media-url.js'
// Todo HTML vindo do editor passa por aqui antes de ir ao banco (proteção contra XSS).
export const clean = html => sanitizeHtml(html || '', { allowedTags: ['p', 'h2', 'h3', 'strong', 'em', 'u', 'ul', 'ol', 'li', 'a', 'img', 'br', 'blockquote', 'span'],
  allowedAttributes: { a: ['href', 'target', 'rel'], img: ['src', 'alt'], span: ['style'] }, allowedStyles: { span: { color: [/^#[0-9a-f]{6}$/i, /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i] } }, allowedSchemes: ['http', 'https'], allowProtocolRelative: false, exclusiveFilter: f => f.tag === 'img' && !mediaUrls.isImageUrl(f.attribs.src || ''), allowedClasses: { img: ['img-left', 'img-right', 'img-center', 'img-sm', 'img-md', 'img-lg'] },
  transformTags: { div: sanitizeHtml.simpleTransform('p'), a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer', target: '_blank' }) } })
