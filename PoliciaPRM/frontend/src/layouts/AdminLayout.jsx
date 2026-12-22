import { useState, useEffect } from 'react'; import { NavLink, Outlet, Link, useLocation } from 'react-router-dom'; import { ArrowLeft, Menu } from 'lucide-react'
import Logo from '../components/Logo.jsx'; import { adminNav } from '../routes/nav.js'; import { useAuth } from '../context/AuthContext.jsx'; import { useApi } from '../hooks/useApi.js'; import ThemeToggle from '../components/ThemeToggle.jsx'
export default function AdminLayout() {
  const { pathname } = useLocation(); const { user } = useAuth(); const [menu, setMenu] = useState(false); useEffect(() => setMenu(false), [pathname])
  const { data: pend, reload: reloadPending } = useApi(user.permissions.includes('admin.requests') ? '/requests' : null); const pending = pend ? pend.length : 0
  // O contador do menu atualiza na hora quando uma solicitação é aprovada/recusada (evento) e a cada minuto (outro admin pode ter decidido)
  useEffect(() => { const f = () => reloadPending(); window.addEventListener('atlas:requests-changed', f); const t = setInterval(f, 60000); return () => { window.removeEventListener('atlas:requests-changed', f); clearInterval(t) } }, [reloadPending])
  return (<div className="shell admin">{menu && <div className="scrim" onClick={() => setMenu(false)} />}
    <aside className={`side admin ${menu ? 'open' : ''}`}><span className="admin-tag">PAINEL ADMINISTRATIVO</span><div className="admin-side-brand"><Logo dark /><ThemeToggle onDark /></div>
      {adminNav.filter(i => user.permissions.includes(i.perm)).map(({ to, label, icon: I }) => (<NavLink key={to} to={to} end={to === '/admin'} className={({ isActive }) => `nav ${isActive ? 'active' : ''}`}><I size={18} strokeWidth={1.75} />{label}{to === '/admin/solicitacoes' && pending > 0 && <span className="count">{pending}</span>}</NavLink>))}
      <Link to="/" className="btn back-btn"><ArrowLeft size={16} strokeWidth={1.75} />Voltar ao System</Link></aside>
    <div><header className="admin-top"><button className="btn btn-ghost menu-btn" aria-label="Abrir menu" onClick={() => setMenu(true)}><Menu size={20} strokeWidth={1.75} /></button><span className="meta">Painel administrativo</span><ThemeToggle /></header><main className="content"><Outlet /></main></div></div>)
}
