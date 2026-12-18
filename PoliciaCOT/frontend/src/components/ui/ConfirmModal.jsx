import { useState, useEffect } from 'react'; import Modal from './Modal.jsx'
// tone: 'primary' | 'ok' | 'danger'. requireText: exige digitar o texto para liberar o botão (ações críticas).
export default function ConfirmModal({ open, onClose, title, children, confirmLabel = 'Confirmar', onConfirm, tone = 'primary', requireText }) {
  const [t, setT] = useState(''); useEffect(() => { if (!open) setT('') }, [open])
  const ok = !requireText || t.trim().toLowerCase() === requireText.toLowerCase()
  return <Modal open={open} onClose={onClose} title={title} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className={`btn ${tone === 'danger' ? 'btn-danger' : tone === 'ok' ? 'btn-ok' : 'btn-primary'}`} disabled={!ok} onClick={onConfirm}>{confirmLabel}</button></>}>
    {children}{requireText && <div className="field" style={{ marginTop: 16 }}><label htmlFor="cf">Para confirmar, digite <strong>{requireText}</strong></label><div className="input"><input id="cf" value={t} onChange={e => setT(e.target.value)} autoComplete="off" /></div></div>}</Modal>
}
