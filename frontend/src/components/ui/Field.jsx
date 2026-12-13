import { useState } from 'react'; import { Eye, EyeOff, AlertTriangle } from 'lucide-react'
// Campos de senha ganham botão de mostrar/ocultar e aviso de Caps Lock automaticamente.
export default function Field({ label, icon: Icon, hint, error, id, type, ...p }) {
  const [show, setShow] = useState(false); const [caps, setCaps] = useState(false); const pw = type === 'password'
  const chk = e => pw && setCaps(!!(e.getModifierState && e.getModifierState('CapsLock')))
  return (<div className="field"><label htmlFor={id}>{label}</label>
    <div className="input" style={error ? { borderColor: 'var(--red)' } : null}>{Icon && <Icon size={16} strokeWidth={1.75} />}
      <input id={id} type={pw && show ? 'text' : type} {...p} onKeyUp={chk} onKeyDown={chk} onBlur={e => { setCaps(false); p.onBlur && p.onBlur(e) }} aria-invalid={error ? true : undefined} />
      {pw && <button type="button" className="eye" onClick={() => setShow(s => !s)} aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}>{show ? <EyeOff size={16} strokeWidth={1.75} /> : <Eye size={16} strokeWidth={1.75} />}</button>}</div>
    {caps && <span className="hint caps"><AlertTriangle size={14} strokeWidth={1.75} />Caps Lock ativado</span>}
    {error ? <span className="err" role="alert">{error}</span> : hint && <span className="hint">{hint}</span>}</div>)
}
