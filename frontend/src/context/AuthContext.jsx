import { createContext, useContext, useEffect, useRef, useState } from 'react'; import { useLocation } from 'react-router-dom'; import { authService } from '../services/api.js'
const Ctx = createContext(null); export const useAuth = () => useContext(Ctx)
export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: true, user: null }); const apply = u => { setState({ loading: false, user: u }); return u }
  useEffect(() => { authService.me().then(apply).catch(() => setState({ loading: false, user: null })) }, [])
  useEffect(() => { const f = () => setState({ loading: false, user: null }); window.addEventListener('atlas:unauthorized', f); return () => window.removeEventListener('atlas:unauthorized', f) }, [])
  useEffect(() => { const f = () => authService.me().then(u => setState(s => s.user ? { loading: false, user: u } : s)).catch(() => {}); window.addEventListener('focus', f); const t = setInterval(f, 60000); return () => { window.removeEventListener('focus', f); clearInterval(t) } }, []) // atualiza permissões (ex.: entrou numa divisão)
  const loc = useLocation(); const last = useRef(Date.now()) // ao trocar de página, confere se as permissões mudaram (ex.: entrou numa divisão)
  useEffect(() => { if (Date.now() - last.current < 15000) return; last.current = Date.now(); authService.me().then(u => setState(s => s.user ? { loading: false, user: u } : s)).catch(() => {}) }, [loc.pathname])
  const login = async (nick, pw) => apply(await authService.login(nick, pw)); const logout = async () => { try { await authService.logout() } finally { setState({ loading: false, user: null }) } }
  return <Ctx.Provider value={{ ...state, login, logout }}>{children}</Ctx.Provider>
}
