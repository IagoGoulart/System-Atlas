import { useEffect, useRef } from 'react'; import { X } from 'lucide-react'
export default function Modal({ open, onClose, title, children, footer, wide }) {
  const dialogRef = useRef(null); const closeRef = useRef(onClose); closeRef.current = onClose
  useEffect(() => {
    if (!open) return
    const dialog = dialogRef.current; const previous = document.activeElement
    const focusable = () => [...dialog.querySelectorAll('button:not([disabled]),a[href],input:not([type="hidden"]):not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(el => el.getClientRects().length)
    focusable()[0]?.focus()
    const handleKey = event => {
      if (event.key === 'Escape') { closeRef.current(); return }
      if (event.key !== 'Tab') return
      const items = focusable(); const first = items[0]; const last = items[items.length - 1]
      if (!first) { event.preventDefault(); dialog.focus(); return }
      if (!dialog.contains(document.activeElement) || (event.shiftKey && document.activeElement === first)) {
        event.preventDefault(); (event.shiftKey ? last : first).focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus()
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => { document.removeEventListener('keydown', handleKey); previous?.focus?.() }
  }, [open])
  if (!open) return null
  return (<div className="overlay" onMouseDown={e => e.target === e.currentTarget && onClose()}>
    <div ref={dialogRef} className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
      <div className="modal-h"><h2>{title}</h2><button className="btn btn-ghost" style={{ padding: 0, width: 32, height: 32 }} onClick={onClose} aria-label="Fechar"><X size={18} strokeWidth={1.75} /></button></div>
      <div className="modal-b">{children}</div>{footer && <div className="modal-f">{footer}</div>}</div></div>)
}
