import sanitizeHtml from 'sanitize-html'; import { mediaUrls } from './media-url.js'
// Todo HTML vindo do editor passa por aqui antes de ir ao banco (proteção contra XSS).
export const clean = html => sanitizeHtml(html || '', { allowedTags: ['p', 'h2', 'h3', 'strong', 'em', 'u', 'ul', 'ol', 'li', 'a', 'img', 'br', 'blockquote', 'span'],
  allowedAttributes: { a: ['href', 'target', 'rel'], img: ['src', 'alt'], span: ['style'] }, allowedStyles: { span: { color: [/^#[0-9a-f]{6}$/i, /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i] } }, allowedSchemes: ['http', 'https'], allowProtocolRelative: false, exclusiveFilter: f => f.tag === 'img' && !mediaUrls.isImageUrl(f.attribs.src || ''), allowedClasses: { img: ['img-left', 'img-right', 'img-center', 'img-sm', 'img-md', 'img-lg'] },
  transformTags: { div: sanitizeHtml.simpleTransform('p'), a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer', target: '_blank' }) } })

// ===== Editor HTML (Avançado) — só para Documentos e Scripts =====
// `clean` (acima) continua sendo o sanitizador do editor visual e das publicações, sem nenhuma alteração.
// Aqui a whitelist é maior (títulos, tabelas, código, seções, estilos de aparência...), mas continua fechada: nada de script, iframe, object, embed, form,
// eventos inline, URLs javascript:/data:, name, ids sem prefixo ou classes que não sejam as do próprio documento (isso isola o conteúdo da interface).
export const DOC_CLASSES = ['img-left', 'img-right', 'img-center', 'img-sm', 'img-md', 'img-lg', 'doc-callout', 'doc-info', 'doc-warn', 'doc-danger', 'doc-success', 'doc-muted', 'doc-center', 'doc-right', 'doc-lead']
const COLOR = [/^#[0-9a-f]{3}$/i, /^#[0-9a-f]{6}$/i, /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i]
const ADV_TAGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'strong', 'b', 'em', 'i', 'u', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'div', 'span', 'blockquote', 'hr', 'img', 'a', 'pre', 'code',
  'header', 'section', 'footer', 'nav', 'article', 'aside'] // só estrutura semântica: sem comportamento nenhum
// Estilos inline permitidos: só propriedades de aparência, cada uma com valores FECHADOS (regex). Nada de position/top/left/z-index/transform/opacity/
// filter/cursor, nada de url(), var(), calc(), gradientes, !important, valores negativos (não dá para sobrepor a interface) ou tamanhos gigantes.
const LEN = '(?:0|\\d{1,3}(?:\\.\\d{1,2})?(?:px|em|rem)|(?:\\d{1,2}|100)(?:\\.\\d{1,2})?%)'; const TOK = '(?:#[0-9a-f]{3}|#[0-9a-f]{6}|rgb\\(\\s*\\d{1,3}\\s*,\\s*\\d{1,3}\\s*,\\s*\\d{1,3}\\s*\\))'
const SPACE = [new RegExp(`^${LEN}(?: ${LEN}){0,3}$`)]; const MARGIN = [new RegExp(`^(?:${LEN}|auto)(?: (?:${LEN}|auto)){0,3}$`)]
const BORDER = [new RegExp(`^${LEN} (?:solid|dashed|dotted) ${TOK}$`, 'i'), /^none$/i]
const STYLES = { color: COLOR, 'background-color': COLOR, background: COLOR,
  margin: MARGIN, 'margin-top': MARGIN, 'margin-right': MARGIN, 'margin-bottom': MARGIN, 'margin-left': MARGIN,
  padding: SPACE, 'padding-top': SPACE, 'padding-right': SPACE, 'padding-bottom': SPACE, 'padding-left': SPACE,
  border: BORDER, 'border-top': BORDER, 'border-right': BORDER, 'border-bottom': BORDER, 'border-left': BORDER, 'border-radius': SPACE,
  'font-size': [/^\d{1,2}(?:\.\d{1,2})?(?:px|em|rem|%)$/], 'font-weight': [/^(normal|bold|[1-9]00)$/], 'font-style': [/^(normal|italic)$/], 'font-family': [/^[A-Za-z0-9 ,'"-]{1,100}$/],
  'line-height': [/^\d(?:\.\d{1,2})?$/, /^\d{1,3}(?:\.\d{1,2})?(?:px|em|%)$/], 'letter-spacing': [/^(?:0|\d{1,2}(?:\.\d{1,2})?(?:px|em))$/],
  'text-align': [/^(left|right|center|justify)$/], 'text-transform': [/^(none|uppercase|lowercase|capitalize)$/], 'text-decoration': [/^(none|underline|line-through)$/],
  display: [/^(block|inline-block|inline)$/], 'box-sizing': [/^(border-box|content-box)$/],
  'white-space': [/^(nowrap|normal)$/], 'vertical-align': [/^(top|middle|bottom|baseline)$/], 'border-collapse': [/^(collapse|separate)$/], 'table-layout': [/^(auto|fixed)$/],
  'min-width': [/^(?:\d{1,2}|100)%$/, /^(?:\d{1,3}|1[0-5]\d{2}|1600)px$/], 'max-width': [/^(?:\d{1,2}|100)%$/, /^(?:\d{1,3}|1[0-5]\d{2}|1600)px$/], width: [/^(?:\d{1,2}|100)%$/, /^(?:\d{1,3}|1[0-5]\d{2}|1600)px$/], height: [/^\d{1,3}px$/] }
// id: só nomes simples, sempre com o prefixo "d-" (um documento nunca colide com ids do sistema). Links "#algo" são reescritos para o mesmo prefixo,
// então índices e "voltar ao topo" funcionam. Link externo: só http/https, em nova aba. Qualquer outro destino (relativo, javascript:, mailto...) perde o href.
// IDEMPOTENTE: o editor mostra o corpo já salvo (ids com "d-") e salvar de novo sanitiza outra vez. Por isso tira qualquer "d-" já existente antes de pôr um só
// (e assim também corrige documentos que já acumularam "d-d-d-"). Sem isso o prefixo crescia a cada salvamento.
const ID = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/; const ns = v => { const base = v.replace(/^(?:d-)+/, ''); return ID.test(base) ? `d-${base}` : null }
const rewrite = (tagName, attribs) => {
  const a = { ...attribs }
  if (typeof a.style === 'string') a.style = a.style.replace(/!\s*important/gi, '') // sem !important: o documento não briga com as regras do tema
  if ('id' in a) { const v = ns(a.id); if (v) a.id = v; else delete a.id }
  if (tagName === 'a') { const h = (a.href || '').trim()
    if (h.startsWith('#')) { const v = ns(h.slice(1)); if (v) a.href = `#${v}`; else delete a.href; delete a.target; delete a.rel }
    else if (/^https?:\/\//i.test(h)) { a.rel = 'noopener noreferrer'; a.target = '_blank' }
    else delete a.href }
  return { tagName, attribs: a } }
export const cleanAdvanced = html => sanitizeHtml(html || '', {
  allowedTags: ADV_TAGS,
  allowedAttributes: { a: ['href', 'target', 'rel'], img: ['src', 'alt'], td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan'], '*': ['style', 'class', 'id'] },
  allowedStyles: { '*': STYLES },
  allowedClasses: { '*': DOC_CLASSES },
  allowedSchemes: ['http', 'https'], allowProtocolRelative: false,
  exclusiveFilter: f => f.tag === 'img' && !mediaUrls.isImageUrl(f.attribs.src || ''), // imagem só se for upload do próprio sistema
  transformTags: { '*': rewrite } })
// Escolhe o sanitizador pelo editor usado. Qualquer valor desconhecido cai no visual (o comportamento de sempre).
export const cleanFor = editor => editor === 'html' ? cleanAdvanced : clean
