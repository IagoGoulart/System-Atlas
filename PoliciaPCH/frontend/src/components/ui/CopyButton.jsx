import { useState } from 'react'; import { Copy, Check } from 'lucide-react'
export default function CopyButton({ text, label = 'Copiar', primary, small }) {
  const [ok, setOk] = useState(false); const [failed, setFailed] = useState(false)
  const fallback = () => { const el = document.createElement('textarea'); el.value = text; el.readOnly = true; el.style.position = 'fixed'; el.style.opacity = '0'; document.body.appendChild(el); el.select(); el.setSelectionRange(0, text.length); let done = false; try { done = document.execCommand('copy') } catch { /* navegador sem suporte */ } el.remove(); return done }
  const go = async () => { let done = true; try { await navigator.clipboard.writeText(text) } catch { done = fallback() } setOk(done); setFailed(!done); setTimeout(() => { setOk(false); setFailed(false) }, 3000) }
  return <button className={`btn ${primary ? 'btn-primary' : ''} ${small ? 'btn-sm' : ''}`} onClick={go}>{ok ? <Check size={16} strokeWidth={1.75} /> : <Copy size={16} strokeWidth={1.75} />}{ok ? 'Copiado!' : failed ? 'Não copiou: selecione o código' : label}</button>
}
