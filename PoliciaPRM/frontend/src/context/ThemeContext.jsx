import { createContext, useContext, useLayoutEffect, useState } from 'react'

const STORAGE_KEY = 'system-atlas-theme'
const ThemeContext = createContext({ theme: 'light', toggleTheme: () => {} })

function getSavedTheme() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light'
  } catch (error) {
    console.warn('Não foi possível ler a preferência de tema salva.', error)
    return 'light'
  }
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(getSavedTheme)

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      window.localStorage.setItem(STORAGE_KEY, theme)
    } catch (error) {
      console.error('Não foi possível salvar a preferência de tema.', error)
    }
  }, [theme])

  const toggleTheme = () => setTheme(current => current === 'dark' ? 'light' : 'dark')

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>
}

export const useTheme = () => useContext(ThemeContext)
