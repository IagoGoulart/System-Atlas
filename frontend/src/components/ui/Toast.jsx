import { createContext, useContext, useState, useCallback } from 'react'; import { CheckCircle2, XCircle } from 'lucide-react'
const Ctx = createContext(() => {})
export const useToast = () => useContext(Ctx) // uso: toast('Mensagem') ou toast('Erro', 'error')
export function ToastProvider({ children }) {
  const [items, set] = useState([])
  const push = useCallback((msg, tone = 'success') => { const id = Math.random(); set(a => [...a, { id, msg, tone }]); setTimeout(() => set(a => a.filter(x => x.id !== id)), 4000) }, [])
  return (<Ctx.Provider value={push}>{children}<div className="toasts" role="status" aria-live="polite">{items.map(t => (
    <div key={t.id} className={`toast toast-${t.tone}`}>{t.tone === 'error' ? <XCircle size={18} strokeWidth={1.75} color="#B91C1C" /> : <CheckCircle2 size={18} strokeWidth={1.75} color="#15803D" />}{t.msg}</div>))}</div></Ctx.Provider>)
}
