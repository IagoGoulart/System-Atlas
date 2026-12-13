import { Outlet } from 'react-router-dom'
import { Eye, FileText, Shield, ShieldCheck } from 'lucide-react'
import Logo from '../components/Logo.jsx'
import ThemeToggle from '../components/ThemeToggle.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { useTheme } from '../context/ThemeContext.jsx'

const pillars = [
  [Shield, 'Gestão militar', 'Patentes, promoções e histórico em um só lugar.'],
  [FileText, 'Informação centralizada', 'Documentos, orientações e conteúdos da corporação.'],
  [Eye, 'Segurança e transparência', 'Ações importantes registradas com responsável e data.'],
]

export default function AuthLayout() {
  const settings = useSettings()
  const { theme } = useTheme()
  const overlay = theme === 'dark' ? '#171A22' : 'var(--primary)'
  const background = settings.loginBgUrl
    ? {
        backgroundImage: `linear-gradient(color-mix(in srgb, ${overlay} 82%, transparent), color-mix(in srgb, ${overlay} 94%, transparent)), url(${settings.loginBgUrl})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }
    : undefined

  return (
    <div className="auth">
      <aside className="auth-left" style={background}>
        <div className="auth-brand-top">
          <Logo dark />
          <div className="auth-brand-actions">
            <span className="auth-secure-label"><ShieldCheck size={15} strokeWidth={1.8} /> Ambiente seguro</span>
            <ThemeToggle onDark />
          </div>
        </div>
        <div className="auth-brand-content">
          <p className="auth-eyebrow"><span /> PORTAL INSTITUCIONAL</p>
          <h2>{settings.institutionalText || 'Sua jornada na corporação, em um só lugar.'}</h2>
          <p className="lead">Acompanhe sua trajetória, encontre informações oficiais e mantenha tudo em movimento.</p>
        </div>
        <div className="auth-pillars">
          {pillars.map(([Icon, title, description]) => (
            <div className="pillar" key={title}>
              <span className="pi"><Icon size={20} strokeWidth={1.75} /></span>
              <div><strong>{title}</strong><p>{description}</p></div>
            </div>
          ))}
        </div>
        <div className="auth-emblem" aria-hidden="true"><ShieldCheck size={248} strokeWidth={0.7} /></div>
      </aside>
      <main className="auth-right">
        <div className="auth-content">
          <div className="auth-mobile-logo">
            <Logo />
            <div className="auth-mobile-actions">
              <span className="auth-mobile-label"><ShieldCheck size={14} strokeWidth={1.8} /> Acesso oficial</span>
              <ThemeToggle />
            </div>
          </div>
          <section className="auth-form" aria-label="Acesso ao sistema"><Outlet /></section>
        </div>
        <p className="auth-foot meta"><ShieldCheck size={14} strokeWidth={1.8} /> Acesso restrito a membros da corporação</p>
      </main>
    </div>
  )
}
