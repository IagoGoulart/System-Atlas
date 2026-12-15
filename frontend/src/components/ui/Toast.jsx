import { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react'; import { CheckCircle2, XCircle, Loader2, X } from 'lucide-react'
const Ctx = createContext(() => {})
export const useToast = () => useContext(Ctx) // uso: toast('Mensagem') ou toast('Erro', 'error')
const SUCCESS_MS = 5000
export function ToastProvider({ children }) {
  const [items, set] = useState([]); const [sending, setSending] = useState(0); const timers = useRef(new Map())
  // Feedback imediato durante o envio de imagens (Nielsen #1: visibilidade do estado do sistema)
  useEffect(() => { const a = () => setSending(n => n + 1), b = () => setSending(n => Math.max(0, n - 1)); window.addEventListener('atlas:upload-start', a); window.addEventListener('atlas:upload-end', b); return () => { window.removeEventListener('atlas:upload-start', a); window.removeEventListener('atlas:upload-end', b) } }, [])
  const close = useCallback(id => { clearTimeout(timers.current.get(id)); timers.current.delete(id); set(a => a.filter(x => x.id !== id)) }, [])
  const arm = useCallback(id => { clearTimeout(timers.current.get(id)); timers.current.set(id, setTimeout(() => close(id), SUCCESS_MS)) }, [close])
  const pause = id => { clearTimeout(timers.current.get(id)); timers.current.delete(id) }
  // Sucesso some sozinho (e pausa com mouse/foco em cima). Erro fica até a pessoa fechar (Nielsen #3: controle e liberdade).
  const push = useCallback((msg, tone = 'success') => { const id = Math.random(); set(a => [...a, { id, msg, tone }]); if (tone !== 'error') arm(id) }, [arm])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  return (<Ctx.Provider value={push}>{children}<div className="toasts" aria-live="polite">{sending > 0 && <div className="toast" key="sending" role="status"><Loader2 size={18} strokeWidth={1.75} className="spin" />Enviando imagem…</div>}{items.map(t => (
    <div key={t.id} className={`toast toast-${t.tone}`} role={t.tone === 'error' ? 'alert' : 'status'} onMouseEnter={() => t.tone !== 'error' && pause(t.id)} onMouseLeave={() => t.tone !== 'error' && arm(t.id)} onFocus={() => t.tone !== 'error' && pause(t.id)} onBlur={() => t.tone !== 'error' && arm(t.id)}>{t.tone === 'error' ? <XCircle size={18} strokeWidth={1.75} color="#B91C1C" /> : <CheckCircle2 size={18} strokeWidth={1.75} color="#15803D" />}<span style={{ flex: 1 }}>{t.msg}</span><button type="button" className="toast-close" aria-label="Fechar aviso" onClick={() => close(t.id)}><X size={16} strokeWidth={1.75} /></button></div>))}</div></Ctx.Provider>)
}
