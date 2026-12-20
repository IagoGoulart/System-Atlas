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
  for (const bad of ['onclick', 'onerror', 'onload', 'onmouseover', 'id=', 'name=', 'data-x', 'contenteditable', 'tabindex', 'accesskey', 'formaction', 'srcdoc', 'srcset', 'width', 'height', 'download', 'ping', 'xmlns']) assert.ok(!out.toLowerCase().includes(bad), `${bad}: ${out}`)
})

test('editor HTML: URLs perigosas (javascript:, data:, vbscript:, file:, ofuscadas) são bloqueadas em links e imagens', () => {
  const links = ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'java\tscript:alert(1)', 'java&#x09;script:alert(1)', '&#106;avascript:alert(1)', 'jav&#x61;script:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:msgbox(1)', 'file:///etc/passwd', '//evil.test/x', 'mailto:a@b.c', 'ftp://x.test']
  for (const l of links) { const out = run(`<a href="${l}">x</a>`); assert.ok(!/href=/.test(out), `${l} -> ${out}`) }
  for (const src of ['javascript:alert(1)', 'data:image/png;base64,AAAA', 'data:image/svg+xml,<svg onload=alert(1)>', 'https://evil.test/x.png', 'http://res.cloudinary.com/x.png', '//evil.test/x.png', '/uploads/../x.png', `/uploads/${HEX}.svg`, '/api/users/me', 'x.png']) assert.equal(run(`<img src="${src}">`), '', src)
})

test('editor HTML: CSS inline só com propriedades e valores permitidos', () => {
  const out = run(`<p style="color:#ff0000;text-align:center;font-weight:bold;font-style:italic;text-decoration:underline">ok</p><p style="position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:99999;background:url(https://evil.test/x);display:none;opacity:0;font-size:99px;margin:-999px;transform:scale(9);color:red;behavior:url(x);expression(alert(1))">x</p><span style="color:expression(alert(1))">e</span><span style="color:url(javascript:alert(1))">u</span><span style="background-color:#000">bg</span>`)
  assert.ok(out.includes('color:#ff0000') && out.includes('text-align:center') && out.includes('font-weight:bold') && out.includes('font-style:italic') && out.includes('text-decoration:underline'))
  for (const bad of ['position', 'fixed', 'top:', 'left:', 'width', 'height', 'z-index', 'url(', 'display', 'opacity', 'font-size', 'margin', 'transform', 'expression', 'behavior', 'background', 'color:red', 'javascript']) assert.ok(!out.includes(bad), `${bad}: ${out}`)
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
