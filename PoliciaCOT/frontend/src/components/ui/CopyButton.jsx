import { useState } from 'react'; import { Copy, Check } from 'lucide-react'
export default function CopyButton({ text, label = 'Copiar', primary, small }) {
  const [ok, setOk] = useState(false)
  const go = async () => { try { await navigator.clipboard.writeText(text) } catch { /* TODO(estagiário): fallback p/ navegadores sem clipboard */ } setOk(true); setTimeout(() => setOk(false), 2000) }
  return <button className={`btn ${primary ? 'btn-primary' : ''} ${small ? 'btn-sm' : ''}`} onClick={go}>{ok ? <Check size={16} strokeWidth={1.75} /> : <Copy size={16} strokeWidth={1.75} />}{ok ? 'Copiado!' : label}</button>
}
