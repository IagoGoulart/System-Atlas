import { useEffect } from 'react'; import { X } from 'lucide-react'
export default function Modal({ open, onClose, title, children, footer, wide }) {
  useEffect(() => { if (!open) return; const f = e => e.key === 'Escape' && onClose(); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [open, onClose])
  if (!open) return null
  return (<div className="overlay" onMouseDown={e => e.target === e.currentTarget && onClose()}>
    <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-h"><h2>{title}</h2><button className="btn btn-ghost" style={{ padding: 0, width: 32, height: 32 }} onClick={onClose} aria-label="Fechar"><X size={18} strokeWidth={1.75} /></button></div>
      <div className="modal-b">{children}</div>{footer && <div className="modal-f">{footer}</div>}</div></div>)
}
