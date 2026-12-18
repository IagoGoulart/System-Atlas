import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../context/ThemeContext.jsx'

export default function ThemeToggle({ onDark = false }) {
  const { theme, toggleTheme } = useTheme()
  const nextTheme = theme === 'dark' ? 'claro' : 'escuro'
  const Icon = theme === 'dark' ? Sun : Moon

  return (
    <button
      type="button"
      className={`btn btn-ghost theme-toggle${onDark ? ' theme-toggle-on-dark' : ''}`}
      aria-label={`Ativar tema ${nextTheme}`}
      aria-pressed={theme === 'dark'}
      title={`Ativar tema ${nextTheme}`}
      onClick={toggleTheme}
    >
      <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
    </button>
  )
}
