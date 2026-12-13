import { createContext, useCallback, useContext, useEffect, useState } from 'react'; import { api } from '../services/api.js'; import { isHex, shade, tint } from '../utils/color.js'; import { useTheme } from './ThemeContext.jsx'
const DEF = { systemName: 'SYSTEM ATLAS', institutionalText: '', logoUrl: null, primaryColor: '#1E463A', secondaryColor: '#2F6F5E', loginBgUrl: null, faviconUrl: null, profileBanners: [] }
const Ctx = createContext({ ...DEF, reload: () => {} }); export const useSettings = () => useContext(Ctx)
// Nome, logotipo, cores e imagem de fundo vêm das Configurações Gerais e valem para todo o sistema.
// Ícone padrão (sem favicon e sem brasão): letra inicial do nome do System sobre a cor principal.
const esc = t => t.replace(/[&<>"']/g, '')
const letterIcon = (name, color) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='14' fill='${isHex(color) ? color : '#1E463A'}'/><text x='32' y='45' font-size='38' font-family='Arial,sans-serif' font-weight='700' text-anchor='middle' fill='#fff'>${esc((name || 'A').charAt(0).toUpperCase())}</text></svg>`)
export function SettingsProvider({ children }) {
  const [s, set] = useState(DEF); const { theme } = useTheme(); const reload = useCallback(() => api('/settings/public').then(d => set({ ...DEF, ...Object.fromEntries(Object.entries(d).filter(([, v]) => v != null && v !== '')) })).catch(() => {}), [])
  useEffect(() => { reload() }, [reload]); useEffect(() => { document.title = s.systemName }, [s.systemName])
  // Favicon (ícone da aba): o enviado em Configurações; sem ele, o brasão; sem brasão, a letra do nome.
  useEffect(() => { let el = document.querySelector('link[rel~="icon"]'); if (!el) { el = document.createElement('link'); el.rel = 'icon'; document.head.appendChild(el) }
    const src = s.faviconUrl || s.logoUrl; if (src) { el.removeAttribute('type'); el.href = src } else { el.type = 'image/svg+xml'; el.href = letterIcon(s.systemName, s.primaryColor) } }, [s.faviconUrl, s.logoUrl, s.systemName, s.primaryColor])
  useEffect(() => { const st = document.documentElement.style; if (isHex(s.primaryColor)) { st.setProperty('--primary', s.primaryColor); st.setProperty('--primary-hover', shade(s.primaryColor, -0.25)); st.setProperty('--tint', theme === 'dark' ? `color-mix(in srgb, ${s.primaryColor} 24%, var(--surface))` : tint(s.primaryColor, 0.92)) }
    if (isHex(s.secondaryColor)) { st.setProperty('--secondary', s.secondaryColor); st.setProperty('--secondary-tint', theme === 'dark' ? `color-mix(in srgb, ${s.secondaryColor} 22%, var(--surface))` : tint(s.secondaryColor, 0.9)) } }, [s.primaryColor, s.secondaryColor, theme])
  return <Ctx.Provider value={{ ...s, reload }}>{children}</Ctx.Provider>
}
