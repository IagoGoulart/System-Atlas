
import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api } from '../services/api.js'
import { isHex, shade, tint } from '../utils/color.js'
import { useTheme } from './ThemeContext.jsx'

const DEF = {
  systemName: 'SYSTEM ATLAS',
  institutionalText: '',
  loginTitle: '',
  logoUrl: null,
  primaryColor: '#1E463A',
  secondaryColor: '#2F6F5E',
  loginBgUrl: null,
  faviconUrl: null,
  profileBanners: [],
}

const Ctx = createContext({ ...DEF, loading: true, reload: () => {} })

export const useSettings = () => useContext(Ctx)

const esc = t => t.replace(/[&<>"']/g, '')

const letterIcon = (name, color) =>
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='14' fill='${isHex(color) ? color : '#1E463A'}'/><text x='32' y='45' font-size='38' font-family='Arial,sans-serif' font-weight='700' text-anchor='middle' fill='#fff'>${esc((name || 'A').charAt(0).toUpperCase())}</text></svg>`
  )

export function SettingsProvider({ children }) {
  const [s, set] = useState(DEF)
  const [loading, setLoading] = useState(true)

  const { theme } = useTheme()

  const reload = useCallback(async () => {
    try {
      const d = await api('/settings/public')

      set({
        ...DEF,
        ...Object.fromEntries(
          Object.entries(d).filter(([, v]) => v != null && v !== '')
        ),
      })
    } catch (error) {
      console.error('Erro ao carregar configurações institucionais:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    reload()
  }, [reload])

  useEffect(() => {
    if (loading) return

    document.title = s.systemName
  }, [s.systemName, loading])

  useEffect(() => {
    if (loading) return

    let el = document.querySelector('link[rel~="icon"]')

    if (!el) {
      el = document.createElement('link')
      el.rel = 'icon'
      document.head.appendChild(el)
    }

    const src = s.faviconUrl || s.logoUrl

    if (src) {
      el.removeAttribute('type')
      el.href = src
    } else {
      el.type = 'image/svg+xml'
      el.href = letterIcon(s.systemName, s.primaryColor)
    }
  }, [s.faviconUrl, s.logoUrl, s.systemName, s.primaryColor, loading])

  useEffect(() => {
    if (loading) return

    const st = document.documentElement.style

    if (isHex(s.primaryColor)) {
      st.setProperty('--primary', s.primaryColor)
      st.setProperty('--primary-hover', shade(s.primaryColor, -0.25))
      st.setProperty(
        '--tint',
        theme === 'dark'
          ? 'color-mix(in srgb, #9AA7BA 12%, var(--surface))'
          : tint(s.primaryColor, 0.92)
      )
    }

    if (isHex(s.secondaryColor)) {
      st.setProperty('--secondary', s.secondaryColor)
      st.setProperty(
        '--secondary-tint',
        theme === 'dark'
          ? 'color-mix(in srgb, #9AA7BA 10%, var(--surface))'
          : tint(s.secondaryColor, 0.9)
      )
    }
  }, [s.primaryColor, s.secondaryColor, theme, loading])

  if (loading) {
    return null
  }

  return (
    <Ctx.Provider value={{ ...s, loading, reload }}>
      {children}
    </Ctx.Provider>
  )
}
