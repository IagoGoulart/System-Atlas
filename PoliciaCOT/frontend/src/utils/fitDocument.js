// Ajusta um documento HTML (já sanitizado pelo servidor) para ocupar o cartão inteiro na tela.
// Não altera o que está salvo no banco: só acrescenta classes na hora de exibir.
// As classes "doc-fit" e "doc-wrap" não passam pelo sanitizador, então o autor não consegue usá-las por conta própria.
const BOX = new Set(['DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'NAV', 'ASIDE'])
const MIN_PAGE = 600 // abaixo disso a largura é intencional (cartão ou caixa pequena) e é respeitada

const narrow = v => {
  const m = /^([\d.]+)(px|em|rem|%)$/.exec(v || '')
  if (!m) return false
  const n = parseFloat(m[1])
  if (m[2] === '%') return n < 80
  return n * (m[2] === 'px' ? 1 : 16) < MIN_PAGE
}
const isPageBox = el => BOX.has(el.tagName) && !narrow(el.style.maxWidth) && !narrow(el.style.width)
const isBlank = el => el.tagName === 'BR' || (el.tagName === 'P' && !el.children.length && !el.textContent.trim())
const hasText = el => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())

// Marca o bloco e, se ele for só um "embrulho" sem cor, desce até o bloco que tem o fundo.
// Devolve true quando encontra um fundo próprio (aí a margem interna do cartão pode sair).
function fit(el) {
  el.classList.add('doc-fit')
  if (el.style.backgroundColor) return true
  const child = el.children.length === 1 && !hasText(el) ? el.children[0] : null
  if (!child || !isPageBox(child) || !fit(child)) return false
  el.classList.add('doc-wrap')
  return true
}

export function fitDocument(html) {
  if (!html || typeof DOMParser === 'undefined') return { html: html || '', bleed: false }
  const { body } = new DOMParser().parseFromString(html, 'text/html') // inerte: não executa script nem carrega imagem
  const items = [...body.children].filter(el => !isBlank(el))
  let bleed = items.length > 0 && !hasText(body)
  for (const el of items) {
    if (!isPageBox(el)) bleed = false
    else if (!fit(el)) bleed = false
  }
  return { html: body.innerHTML, bleed }
}
