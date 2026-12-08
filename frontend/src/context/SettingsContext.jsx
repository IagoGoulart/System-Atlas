import { createContext, useCallback, useContext, useEffect, useState } from 'react'; import { api } from '../services/api.js'; import { isHex, shade, tint } from '../utils/color.js'
const DEF = { systemName: 'SYSTEM ATLAS', institutionalText: '', logoUrl: null, primaryColor: '#1E463A', secondaryColor: '#2F6F5E', loginBgUrl: null }
const Ctx = createContext({ ...DEF, reload: () => {} }); export const useSettings = () => useContext(Ctx)
// Nome, logotipo, cores e imagem de fundo vêm das Configurações Gerais e valem para todo o sistema.
export function SettingsProvider({ children }) {
  const [s, set] = useState(DEF); const reload = useCallback(() => api('/settings/public').then(d => set({ ...DEF, ...Object.fromEntries(Object.entries(d).filter(([, v]) => v != null && v !== '')) })).catch(() => {}), [])
  useEffect(() => { reload() }, [reload]); useEffect(() => { document.title = s.systemName }, [s.systemName])
  useEffect(() => { const st = document.documentElement.style; if (isHex(s.primaryColor)) { st.setProperty('--primary', s.primaryColor); st.setProperty('--primary-hover', shade(s.primaryColor, -0.25)); st.setProperty('--tint', tint(s.primaryColor, 0.92)) }
    if (isHex(s.secondaryColor)) { st.setProperty('--secondary', s.secondaryColor); st.setProperty('--secondary-tint', tint(s.secondaryColor, 0.9)) } }, [s.primaryColor, s.secondaryColor])
  return <Ctx.Provider value={{ ...s, reload }}>{children}</Ctx.Provider>
}
