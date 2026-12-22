// Decide qual editor abre ao EDITAR um documento/script já salvo, sem precisar guardar nada no banco:
// se o conteúdo cabe inteiro no que o editor visual sabe representar, abre o visual (como sempre foi);
// se tem tabela, título H1, bloco de código, classes do documento etc., abre o editor HTML para nada se perder.
// O conteúdo salvo já passou pelo sanitizador do servidor; o DOMParser abaixo é inerte (não executa script nem carrega imagem).
const VISUAL_TAGS = new Set(['P', 'H2', 'H3', 'STRONG', 'EM', 'U', 'UL', 'OL', 'LI', 'A', 'IMG', 'BR', 'BLOCKQUOTE', 'SPAN'])
const IMG_CLASSES = new Set(['img-left', 'img-right', 'img-center', 'img-sm', 'img-md', 'img-lg'])
const SPAN_COLOR = /^\s*color\s*:\s*(#[0-9a-f]{6}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\))\s*;?\s*$/i

export function needsHtmlEditor(html) {
  if (!html || typeof DOMParser === 'undefined') return false
  const doc = new DOMParser().parseFromString(html, 'text/html')
  for (const el of doc.body.querySelectorAll('*')) {
    if (!VISUAL_TAGS.has(el.tagName)) return true
    if (el.hasAttribute('id')) return true // âncoras só existem no editor HTML
    if (el.classList.length && !(el.tagName === 'IMG' && [...el.classList].every(c => IMG_CLASSES.has(c)))) return true
    const style = el.getAttribute('style')
    if (style && !(el.tagName === 'SPAN' && SPAN_COLOR.test(style))) return true
  }
  return false
}
