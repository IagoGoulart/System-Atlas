import { Outlet } from 'react-router-dom'; import { Shield, FileText, Eye } from 'lucide-react'; import Logo from '../components/Logo.jsx'; import { useSettings } from '../context/SettingsContext.jsx'
const pillars = [[Shield, 'Gestão Militar', 'Patentes, promoções e histórico de cada militar em um só lugar.'], [FileText, 'Documentação Centralizada', 'Estatutos, regras e scripts sempre atualizados e fáceis de achar.'], [Eye, 'Auditoria e Transparência', 'Toda ação fica registrada, com responsável, data e hora.']]
export default function AuthLayout() {
  const s = useSettings()
  return (<div className="auth"><aside className="auth-left" style={s.loginBgUrl ? { backgroundImage: `linear-gradient(color-mix(in srgb, var(--primary) 78%, transparent), color-mix(in srgb, var(--primary) 92%, transparent)), url(${s.loginBgUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : null}><Logo dark /><div><h2>{s.institutionalText || 'Organização e hierarquia a serviço da corporação.'}</h2><p className="lead">Um único sistema para gerir militares, documentos e decisões com clareza.</p></div>
    <div className="pillars">{pillars.map(([I, t, d]) => <div className="pillar" key={t}><span className="pi"><I size={20} strokeWidth={1.75} /></span><div><strong>{t}</strong><p>{d}</p></div></div>)}</div></aside>
    <main className="auth-right"><div className="auth-mobile-logo"><Logo /></div><div className="auth-form"><Outlet /></div><p className="auth-foot meta">Acesso restrito a membros da corporação.</p></main></div>)
}
