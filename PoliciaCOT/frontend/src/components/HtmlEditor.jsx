import { useEffect, useMemo, useRef, useState } from 'react'
import { Bold, Code, Heading1, Heading2, ImagePlus, Info, Italic, Link2, List, ListOrdered, Maximize2, Minimize2, Minus, Quote, Table } from 'lucide-react'
import { api, uploadImage } from '../services/api.js'
import { useToast } from './ui/index.js'

// Editor HTML (Avançado) de Documentos e Scripts. Só edita o TEXTO do código: nada que se digita aqui é renderizado direto.
// A pré-visualização vem do servidor, que passa o código pelo mesmo sanitizador usado ao salvar (o que se vê é o que será salvo).
const MAX = 200000
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// Realce de sintaxe leve (sem biblioteca). Todo trecho do código passa por esc() antes de virar HTML do realce.
function attrs(s) {
  let out = '', i = 0, m; const re = /([^\s=]+)(?:(\s*=\s*)("[^"]*"|'[^']*'|[^\s"']+))?/g
  while ((m = re.exec(s))) { out += esc(s.slice(i, m.index)) + `<span class="hx-a">${esc(m[1])}</span>`; if (m[2]) out += esc(m[2]) + `<span class="hx-s">${esc(m[3] || '')}</span>`; i = re.lastIndex }
  return out + esc(s.slice(i))
}
export function highlight(src) {
  let out = '', m; const re = /<!--[\s\S]*?(?:-->|$)|<\/?[A-Za-z][^>]*(?:>|$)|[^<]+|</g
  while ((m = re.exec(src))) {
    const t = m[0]
    if (t.startsWith('<!--')) out += `<span class="hx-c">${esc(t)}</span>`
    else if (/^<\/?[A-Za-z]/.test(t)) { const p = /^(<\/?)([A-Za-z][\w:-]*)([\s\S]*?)(\/?>?)$/.exec(t); out += `<span class="hx-p">${esc(p[1])}</span><span class="hx-t">${esc(p[2])}</span>${attrs(p[3])}<span class="hx-p">${esc(p[4])}</span>` }
    else out += esc(t)
  }
  return out + '\n' // a quebra final mantém a altura da última linha igual à do textarea
}

const TABLE = '\n<table>\n  <thead>\n    <tr><th>Coluna 1</th><th>Coluna 2</th></tr>\n  </thead>\n  <tbody>\n    <tr><td>Dado</td><td>Dado</td></tr>\n  </tbody>\n</table>\n'
const T = ({ icon: I, l, onClick, text }) => <button type="button" className="btn btn-ghost btn-sm" aria-label={l} title={l} onMouseDown={e => e.preventDefault()} onClick={onClick}><I size={16} strokeWidth={1.75} />{text}</button>

export default function HtmlEditor({ label = 'Conteúdo', value = '', onChange }) {
  const toast = useToast(); const ta = useRef(null); const layer = useRef(null); const file = useRef(null); const seq = useRef(0)
  const [full, setFull] = useState(false); const [pane, setPane] = useState('code'); const [prev, setPrev] = useState(''); const [prevState, setPrevState] = useState('idle'); const [busy, setBusy] = useState(false)
  const hl = useMemo(() => highlight(value), [value])

  // Pré-visualização: espera ~0,5 s sem digitar, pede ao servidor o HTML sanitizado e ignora respostas atrasadas.
  useEffect(() => {
    if (!value.trim()) { setPrev(''); setPrevState('idle'); return }
    const id = ++seq.current; setPrevState('loading')
    const t = setTimeout(async () => {
      try { const r = await api('/content/preview', { method: 'POST', body: { html: value, editor: 'html' } }); if (id === seq.current) { setPrev(r.html); setPrevState('ok') } }
      catch { if (id === seq.current) setPrevState('error') }
    }, 500)
    return () => clearTimeout(t)
  }, [value])

  // Tela cheia: trava a rolagem da página e fecha com Esc.
  useEffect(() => {
    if (!full) return
    const old = document.body.style.overflow; document.body.style.overflow = 'hidden'
    const esc = e => { if (e.key === 'Escape') setFull(false) }; document.addEventListener('keydown', esc)
    return () => { document.body.style.overflow = old; document.removeEventListener('keydown', esc) }
  }, [full])

  const sync = () => { if (layer.current && ta.current) layer.current.style.transform = `translate(${-ta.current.scrollLeft}px, ${-ta.current.scrollTop}px)` }

  // Insere no cursor (ou envolve a seleção). Usa execCommand para manter o desfazer (Ctrl+Z) do navegador.
  const put = (before, after = '', placeholder = '') => {
    const el = ta.current; if (!el) return; el.focus()
    const s = el.selectionStart, e = el.selectionEnd, v = el.value, sel = v.slice(s, e) || placeholder, text = before + sel + after
    if (v.length - (e - s) + text.length > MAX) { toast('O conteúdo passou do limite de tamanho.', 'error'); return }
    if (!document.execCommand('insertText', false, text)) onChange(v.slice(0, s) + text + v.slice(e))
    requestAnimationFrame(() => { el.selectionStart = s + before.length; el.selectionEnd = s + before.length + sel.length })
  }
  const link = () => { const url = window.prompt('Endereço do link (começando com https://)'); if (url && /^https?:\/\//i.test(url)) put(`<a href="${url.replace(/"/g, '&quot;')}">`, '</a>', 'texto do link') }
  const image = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return
    if (!f.type.startsWith('image/')) { toast('Selecione um arquivo de imagem válido.', 'error'); return }
    setBusy(true)
    try { const url = await uploadImage(f); put(`<img src="${url}" alt="${esc(f.name.replace(/\.[^.]+$/, '')).replace(/"/g, '&quot;')}">`) } catch (x) { toast(x.message, 'error') } finally { setBusy(false) }
  }

  return (
    <div className={`field hx ${full ? 'hx--full' : ''}`}>
      <div className="hx-head"><label htmlFor="hx-code">{label}</label><button type="button" className="btn btn-ghost btn-sm" aria-pressed={full} onClick={() => setFull(f => !f)}>{full ? <Minimize2 size={16} strokeWidth={1.75} /> : <Maximize2 size={16} strokeWidth={1.75} />}{full ? 'Sair da tela cheia' : 'Tela cheia'}</button></div>
      <div className="editor-tb hx-tb" role="toolbar" aria-label="Inserir elementos">
        <T icon={Heading1} l="Título grande (h1)" onClick={() => put('<h1>', '</h1>', 'Título')} /><T icon={Heading2} l="Título (h2)" onClick={() => put('<h2>', '</h2>', 'Título')} />
        <T icon={Bold} l="Negrito" onClick={() => put('<strong>', '</strong>', 'texto')} /><T icon={Italic} l="Itálico" onClick={() => put('<em>', '</em>', 'texto')} />
        <T icon={List} l="Lista" onClick={() => put('\n<ul>\n  <li>', '</li>\n</ul>\n', 'item')} /><T icon={ListOrdered} l="Lista numerada" onClick={() => put('\n<ol>\n  <li>', '</li>\n</ol>\n', 'item')} />
        <T icon={Table} l="Tabela" onClick={() => put(TABLE)} /><T icon={Link2} l="Link" onClick={link} />
        <T icon={ImagePlus} l="Inserir imagem" text={busy ? 'Enviando…' : 'Imagem'} onClick={() => !busy && file.current.click()} />
        <T icon={Quote} l="Citação" onClick={() => put('<blockquote>', '</blockquote>', 'citação')} /><T icon={Code} l="Bloco de código" onClick={() => put('<pre><code>', '</code></pre>', 'código')} />
        <T icon={Info} l="Caixa de destaque" onClick={() => put('\n<div class="doc-callout doc-info">', '</div>\n', 'Texto em destaque')} /><T icon={Minus} l="Linha divisória" onClick={() => put('\n<hr>\n')} />
        <input ref={file} type="file" accept="image/*" hidden onChange={image} />
      </div>
      <div className="hx-tabs" role="tablist" aria-label="Painel"><button type="button" role="tab" aria-selected={pane === 'code'} className={`tab ${pane === 'code' ? 'on' : ''}`} onClick={() => setPane('code')}>Código</button><button type="button" role="tab" aria-selected={pane === 'preview'} className={`tab ${pane === 'preview' ? 'on' : ''}`} onClick={() => setPane('preview')}>Pré-visualização</button></div>
      <div className="hx-body">
        <div className="hx-pane" data-hidden={pane !== 'code'}>
          <div className="hx-code">
            <div className="hx-layer" aria-hidden="true"><pre ref={layer} dangerouslySetInnerHTML={{ __html: hl }} /></div>
            <textarea id="hx-code" ref={ta} value={value} spellCheck={false} autoCapitalize="off" autoCorrect="off" wrap="off" maxLength={MAX} aria-describedby="hx-hint" onChange={e => onChange(e.target.value)} onScroll={sync} />
          </div>
          <div className="hx-foot"><span id="hx-hint" className="hint">Dica: o código é filtrado ao salvar. Scripts, iframes, eventos (onclick…) e links perigosos são removidos.</span><span className={`hint hx-count ${value.length > MAX * 0.95 ? 'hx-warn' : ''}`}>{value.length.toLocaleString('pt-BR')} / {MAX.toLocaleString('pt-BR')}</span></div>
        </div>
        <div className="hx-pane" data-hidden={pane !== 'preview'}>
          {prev
            ? <div className="hx-prev card prose" aria-label="Pré-visualização" aria-live="polite" dangerouslySetInnerHTML={{ __html: prev }} />
            : <div className="hx-prev card prose" aria-label="Pré-visualização" aria-live="polite"><p className="meta">A pré-visualização aparece aqui enquanto você escreve.</p></div>}
          <div className="hx-foot"><span className="hint">{prevState === 'loading' ? 'Atualizando a pré-visualização…' : prevState === 'error' ? 'Não foi possível atualizar a pré-visualização. Mostrando a última versão.' : 'Esta é exatamente a versão filtrada que será salva.'}</span></div>
        </div>
      </div>
      <details className="hx-help"><summary>Elementos e classes permitidos</summary>
        <p><strong>Tags:</strong> h1–h6, p, br, strong, b, em, i, u, ul, ol, li, table, thead, tbody, tr, td, th, div, span, blockquote, hr, img, a, pre, code, header, section, footer, nav, article, aside.</p>
        <p><strong>Classes:</strong> doc-callout, doc-info, doc-warn, doc-danger, doc-success (caixas de destaque), doc-muted, doc-lead, doc-center, doc-right, img-left, img-right, img-center, img-sm, img-md, img-lg. Elas se adaptam aos temas claro e escuro.</p>
        <p><strong>Estilos inline (style="..."):</strong> cores (color, background-color, background: só hex ou rgb), margin, padding, border e border-radius (só valores positivos, ex.: <code>1px solid #ccc</code>), font-size, font-family, font-weight, font-style, line-height, letter-spacing, text-align, text-transform, text-decoration, display (block, inline-block, inline), box-sizing, width, max-width e height. Não existem position, z-index, transform, url(), gradientes nem !important: eles são removidos ao salvar.</p>
        <p><strong>Cores fixas:</strong> se você definir a cor do texto, defina também a cor de fundo do bloco (ex.: um <code>div</code> com <code>background:#fff;color:#203044</code>). Assim o texto fica legível nos temas claro e escuro. Sem isso, prefira as classes acima.</p>
        <p><strong>Âncoras:</strong> use <code>id="capitulo-1"</code> e <code>href="#capitulo-1"</code> para índices e “voltar ao topo”. Os ids recebem o prefixo <code>d-</code> automaticamente (nos dois lados), então não colidem com o sistema.</p>
        <p><strong>Imagens:</strong> só as enviadas pelo botão Imagem. <strong>Links externos:</strong> só http e https (abrem em nova aba); links para outras páginas do sistema não são aceitos.</p>
      </details>
    </div>
  )
}
