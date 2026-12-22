import './helpers/env.js'
import assert from 'node:assert/strict'; import test from 'node:test'
import { clean, cleanAdvanced, cleanFor } from '../src/utils/sanitize.js'

const HEX = '0123456789abcdef0123456789abcdef'; const IMG = `/uploads/${HEX}.png` // formato legado aceito pelo sistema
const run = h => cleanAdvanced(h)

test('editor HTML: mantém os elementos de documento (títulos, listas, tabelas, código, citação, hr, links, imagem do sistema)', () => {
  const html = `<h1>Título</h1><h4>Sub</h4><p>a<br>b <strong>n</strong><b>n</b><em>i</em><i>i</i><u>u</u></p><ul><li>x</li></ul><ol><li>y</li></ol><table><thead><tr><th colspan="2">H</th></tr></thead><tbody><tr><td rowspan="2">1</td><td>2</td></tr></tbody></table><blockquote>q</blockquote><hr><pre><code>let a = 1</code></pre><div><span>s</span></div><a href="https://exemplo.com">l</a><img src="${IMG}" alt="foto">`
  const out = run(html)
  for (const t of ['<h1>', '<h4>', '<table>', '<thead>', '<tbody>', '<tr>', '<th colspan="2">', '<td rowspan="2">', '<blockquote>', '<hr />', '<pre>', '<code>', '<div>', '<ol>', '<ul>']) assert.ok(out.includes(t), `faltou ${t}: ${out}`)
  assert.ok(out.includes(`<img src="${IMG}" alt="foto" />`)); assert.ok(out.includes('href="https://exemplo.com"')); assert.ok(out.includes('rel="noopener noreferrer"') && out.includes('target="_blank"'))
})

test('editor HTML: elementos perigosos são removidos (script, iframe, object, embed, form, svg, style, link, meta, base...)', () => {
  const out = run('<p>ok</p><script>alert(1)</script><iframe src="https://evil.test"></iframe><object data="x"></object><embed src="x"><form action="/x"><input name="a"><button>b</button></form><svg onload="alert(1)"><script>1</script></svg><math><mi>x</mi></math><style>body{display:none}</style><link rel="stylesheet" href="https://evil.test/x.css"><meta http-equiv="refresh" content="0;url=https://evil.test"><base href="https://evil.test/"><video src="x"></video><audio src="x"></audio><textarea>t</textarea><select><option>o</option></select>')
  assert.equal(out, '<p>ok</p>bx') // sobra só texto puro (do botão e do <mi>), sem nenhuma tag
  for (const bad of ['<script', 'alert(1)', '<iframe', '<object', '<embed', '<form', '<input', '<button', '<svg', '<style', '<link', '<meta', '<base', 'display:none']) assert.ok(!out.includes(bad), bad)
})

test('editor HTML: eventos inline e atributos inseguros somem', () => {
  const out = run(`<p onclick="alert(1)" onmouseover="x()" id="side" name="y" data-x="1" contenteditable="true" tabindex="0" accesskey="a" formaction="/x" srcdoc="<script>1</script>" xmlns="http://x">t</p><img src="${IMG}" onerror="alert(1)" onload="x()" srcset="a 1x" width="9999" height="9999" alt="a"><a href="https://a.test" onclick="x()" download ping="https://evil.test" id="z">l</a><div ONCLICK="x()" OnMouseOver="y()">d</div>`)
  for (const bad of ['onclick', 'onerror', 'onload', 'onmouseover', 'name=', 'data-x', 'contenteditable', 'tabindex', 'accesskey', 'formaction', 'srcdoc', 'srcset', 'width', 'height', 'download', 'ping', 'xmlns', 'id="side"', 'id="z"']) assert.ok(!out.toLowerCase().includes(bad), `${bad}: ${out}`)
  assert.ok(out.includes('id="d-side"') && out.includes('id="d-z"'), 'id só existe com o prefixo d-')
})

test('editor HTML: URLs perigosas (javascript:, data:, vbscript:, file:, ofuscadas) são bloqueadas em links e imagens', () => {
  const links = ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'java\tscript:alert(1)', 'java&#x09;script:alert(1)', '&#106;avascript:alert(1)', 'jav&#x61;script:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:msgbox(1)', 'file:///etc/passwd', '//evil.test/x', 'mailto:a@b.c', 'ftp://x.test']
  for (const l of links) { const out = run(`<a href="${l}">x</a>`); assert.ok(!/href=/.test(out), `${l} -> ${out}`) }
  for (const src of ['javascript:alert(1)', 'data:image/png;base64,AAAA', 'data:image/svg+xml,<svg onload=alert(1)>', 'https://evil.test/x.png', 'http://res.cloudinary.com/x.png', '//evil.test/x.png', '/uploads/../x.png', `/uploads/${HEX}.svg`, '/api/users/me', 'x.png']) assert.equal(run(`<img src="${src}">`), '', src)
})

test('editor HTML: CSS inline — propriedades de aparência passam com valores seguros', () => {
  const css = 'color:#ff0000;background-color:#102943;background:#f5f7fa;text-align:center;font-weight:800;font-style:italic;text-decoration:underline;text-transform:uppercase;font-size:24px;line-height:1.7;letter-spacing:3px;font-family:Georgia,serif;margin:0 auto;padding:10px 16px;padding-bottom:8px;border:2px solid #caa66b;border-left:4px solid rgb(1,2,3);border-radius:12px 12px 0 0;display:inline-block;box-sizing:border-box;max-width:900px;width:50%;height:1px;min-width:100px;white-space:nowrap;vertical-align:top;border-collapse:collapse;table-layout:fixed'
  const out = run(`<div style="${css}">ok</div>`); const n = (out.match(/;/g) || []).length + 1
  assert.equal(n, css.split(';').length, `todas as declarações seguras devem ficar: ${out}`)
})
test('editor HTML: CSS inline — valores e propriedades perigosos são descartados (não dá para sobrepor nem quebrar a interface)', () => {
  const bad = ['position:fixed', 'position:absolute', 'top:0', 'left:0', 'right:0', 'bottom:0', 'z-index:99999', 'transform:scale(9)', 'opacity:0', 'filter:blur(9px)', 'cursor:pointer', 'pointer-events:none', 'float:left', 'overflow:hidden', 'content:"x"', 'visibility:hidden',
    'display:none', 'display:flex', 'display:grid', 'width:100vw', 'height:100vh', 'width:9999px', 'max-width:99999px', 'font-size:999px', 'font-size:99vw', 'margin:-999px', 'margin-left:-10px', 'padding:9999px', 'padding:500%', 'margin:101%', 'width:101%', 'width:1601px', 'max-width:2000px', 'padding:-5px', 'border-radius:9999px',
    'background:url(https://evil.test/x.png)', 'background-image:url(x)', 'background:linear-gradient(red,blue)', 'background:red', 'color:red', 'color:var(--text)', 'color:expression(alert(1))', 'color:url(javascript:alert(1))', 
    'font-family:url(x)', 'font-family:expression(alert(1))', 'border:1px solid url(x)', 'border:1px solid red', 'margin:calc(100% - 1px)', 'line-height:var(--x)', 'behavior:url(x.htc)', '-moz-binding:url(x)', 'animation:x 1s', 'white-space:pre', 'white-space:pre-wrap', 'vertical-align:-999px', 'vertical-align:super', 'border-collapse:inherit', 'table-layout:inherit', 'min-width:9999px', 'min-width:-5px', 'transition:all 1s', 'resize:both', 'clip-path:circle(1px)']
  for (const d of bad) { const out = run(`<p style="${d}">x</p>`); assert.ok(!/style=/.test(out), `deveria descartar "${d}": ${out}`) }
  assert.equal(run('<p style="color:#ff0000 !important;margin:0 !IMPORTANT">x</p>'), '<p style="color:#ff0000;margin:0">x</p>', '!important é removido, o valor seguro fica')
  assert.equal(run('<p style="font-family:Arial;position:fixed">x</p>'), '<p style="font-family:Arial">x</p>', 'tentativa de pegar carona no valor: só o seguro fica')
  const mixed = run('<p style="color:#112233;position:fixed;top:0;background:url(x);margin:4px">x</p>'); assert.equal(mixed, '<p style="color:#112233;margin:4px">x</p>', 'mistura: só o seguro sobrevive')
})
test('editor HTML: estrutura de documento (header, section, footer, nav, article, aside) passa; main, form, dialog e afins não', () => {
  const out = run('<header>h</header><nav>n</nav><section>s</section><article>a</article><aside>x</aside><footer>f</footer><main>m</main><dialog open>d</dialog><details><summary>s</summary>t</details><button>b</button>')
  for (const t of ['header', 'nav', 'section', 'article', 'aside', 'footer']) assert.ok(out.includes(`<${t}>`), t)
  for (const t of ['<main', '<dialog', '<details', '<summary', '<button']) assert.ok(!out.includes(t), t)
})
test('editor HTML: ids ganham o prefixo "d-" (sem colisão/clobbering com o sistema) e links "#x" são reescritos junto, sem abrir nova aba', () => {
  const out = run('<section id="indice"><a href="#cap-1">ir</a></section><h2 id="cap-1">C</h2><a id="root" href="#root">r</a><div id="hx-code"></div><p id="a b"></p><p id="1x"></p><p id="x&quot;onclick=1"></p>')
  assert.ok(out.includes('id="d-indice"') && out.includes('id="d-cap-1"') && out.includes('id="d-root"') && out.includes('id="d-hx-code"'))
  assert.ok(out.includes('<a href="#d-cap-1">ir</a>') && out.includes('href="#d-root"'))
  assert.ok(!/ target=| rel=/.test(out.match(/<a href="#d-cap-1">[^]*?<\/a>/)[0]), 'âncora interna não abre nova aba')
  for (const bad of ['id="root"', 'id="hx-code"', 'id="a b"', 'id="1x"', 'onclick']) assert.ok(!out.includes(bad), bad)
})
test('editor HTML: ids e âncoras são idempotentes — salvar de novo (o editor reenvia o corpo já salvo) NÃO acumula o prefixo; e corrige documentos que já acumularam', () => {
  const src = '<section id="cot-progressao"><a href="#cot-progressao">ir</a><a href="#outro">x</a></section><h2 id="outro">O</h2><p id="d-ja-prefixado">p</p><a href="#d-ja-prefixado">q</a>'
  let s = run(src); const first = s
  for (let i = 0; i < 6; i++) s = run(s)
  assert.equal(s, first, 'após vários salvamentos o resultado não muda')
  assert.ok(first.includes('id="d-cot-progressao"') && first.includes('href="#d-cot-progressao"') && first.includes('id="d-outro"') && first.includes('id="d-ja-prefixado"') && first.includes('href="#d-ja-prefixado"'))
  assert.ok(!/d-d-/.test(first), 'nunca d-d-')
  const stacked = run('<div id="d-d-d-d-cot-progressao"><a href="#d-d-d-d-cot-progressao">ir</a></div>')
  assert.equal(stacked, '<div id="d-cot-progressao"><a href="#d-cot-progressao">ir</a></div>', 'prefixo acumulado volta a um só, id e link juntos')
  for (const bad of ['d-', 'd-d-', 'd-1x', 'd- x']) assert.ok(!/id=/.test(run(`<p id="${bad}">x</p>`)), `id inválido ${bad}`)
})
test('editor HTML: links — só #âncora válida e http(s); relativos, javascript:, data:, mailto e âncoras estranhas perdem o destino', () => {
  for (const h of ['/login', '/api/auth/logout', '../x', 'x.html', '?a=1', '#', '#a b', '#1x', '#x&quot;onclick=1', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'mailto:a@b.c', 'tel:123', '//evil.test']) assert.ok(!/href=/.test(run(`<a href="${h}">x</a>`)), h)
  const ext = run('<a href="https://ok.test/x?y=1#z">x</a>'); assert.ok(ext.includes('href="https://ok.test/x?y=1#z"') && ext.includes('target="_blank"') && ext.includes('rel="noopener noreferrer"'))
  assert.ok(run('<a href="http://ok.test">x</a>').includes('href="http://ok.test"'))
})
test('editor HTML: isolamento — só classes do documento passam; classes da interface (btn, modal, side, topbar...) são removidas', () => {
  const out = run(`<div class="doc-callout doc-warn btn modal side topbar menu-btn card prose">a</div><p class="doc-center nav-item list-item">b</p><table class="card"><tr><td class="doc-muted overlay">c</td></tr></table><img class="img-left img-sm shell" src="${IMG}">`)
  for (const bad of ['btn', 'modal', 'side', 'topbar', 'menu-btn', 'card', 'prose', 'nav-item', 'list-item', 'overlay', 'shell']) assert.ok(!out.includes(bad), `${bad}: ${out}`)
  for (const ok of ['doc-callout', 'doc-warn', 'doc-center', 'doc-muted', 'img-left', 'img-sm']) assert.ok(out.includes(ok), ok)
})

test('editor HTML: vetores clássicos de XSS e mutação não sobrevivem', () => {
  const vectors = ['<img src=x onerror=alert(1)>', '<svg/onload=alert(1)>', '<body onload=alert(1)>', '<scr<script>ipt>alert(1)</scr</script>ipt>', '<<script>alert(1);//<</script>', '<a href="javascript:alert(1)">x</a>', '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>', '<noscript><p title="</noscript><img src=x onerror=alert(1)>">', '<details open ontoggle=alert(1)>', '<input autofocus onfocus=alert(1)>', '<isindex action=javascript:alert(1)>', '<meta http-equiv="refresh" content="0;javascript:alert(1)">', '<div style="background:url(javascript:alert(1))">x</div>', '<p>a<!--[if IE]><script>alert(1)</script><![endif]-->b</p>', '<![CDATA[<script>alert(1)</script>]]>', '<xmp><script>alert(1)</script></xmp>', '<plaintext><script>alert(1)</script>', '<template><script>alert(1)</script></template>', '"><script>alert(1)</script>', '<img src="x" alt="a" onerror="alert(1)"/>', '<table background="javascript:alert(1)"><tr><td>x', '<a href="  &#14;  javascript:alert(1)">x</a>']
  for (const v of vectors) { const out = run(v).toLowerCase(); for (const bad of ['<script', 'onerror', 'onload', 'ontoggle', 'onfocus', 'javascript:', '<svg', '<iframe', '<style', '<meta', '<template', 'alert(1)<']) assert.ok(!out.includes(bad), `${JSON.stringify(v)} -> ${out}`) }
})

test('editor HTML: idempotente (sanitizar de novo não muda nada) e tolerante a entrada vazia/estranha', () => {
  const html = `<h1>T</h1><table><tr><td style="color:#fff">a</td></tr></table><div class="doc-callout">x</div><img src="${IMG}" alt="i"><a href="https://a.test">l</a>`
  const once = run(html); assert.equal(run(once), once)
  for (const v of [undefined, null, '', '   ', 0]) assert.equal(typeof run(v), 'string')
})

test('cleanFor: escolhe o sanitizador; valor desconhecido ou ausente cai no visual (comportamento antigo)', () => {
  assert.equal(cleanFor('html'), cleanAdvanced); assert.equal(cleanFor('visual'), clean); assert.equal(cleanFor(undefined), clean); assert.equal(cleanFor('qualquer'), clean); assert.equal(cleanFor(null), clean)
  assert.ok(cleanFor('html')('<table><tr><td>a</td></tr></table>').includes('<table>'))
  assert.ok(!cleanFor('visual')('<table><tr><td>a</td></tr></table>').includes('<table>'), 'o editor visual continua não aceitando tabela')
})

test('regressão: `clean` (editor visual e publicações) continua com a whitelist antiga e foi mantido sem alterações', () => {
  assert.equal(clean('<h1>a</h1><h2>b</h2><div>c</div><table><tr><td>d</td></tr></table><pre>e</pre><script>x</script><span style="color:#112233;background:red">f</span><p class="x">g</p>'), 'a<h2>b</h2><p>c</p>de<span style="color:#112233">f</span><p>g</p>')
  assert.equal(clean('<a href="javascript:x()">l</a>'), '<a rel="noopener noreferrer" target="_blank">l</a>')
})
