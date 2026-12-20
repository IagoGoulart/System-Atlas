import { useState, useRef, useEffect } from 'react'; import { NavLink, Outlet, useLocation } from 'react-router-dom'; import { Bell, ExternalLink, Menu, LogOut } from 'lucide-react'
import Logo from '../components/Logo.jsx'; import { Avatar } from '../components/ui/index.js'; import NotificationPanel from '../components/NotificationPanel.jsx'; import { useAuth } from '../context/AuthContext.jsx'; import HeaderSearch from '../components/HeaderSearch.jsx'
import { portalNav } from '../routes/nav.js'; import { useApi } from '../hooks/useApi.js'; import { api } from '../services/api.js'; import { ago } from '../utils/format.js'; import ThemeToggle from '../components/ThemeToggle.jsx'
export default function PortalLayout() {
  const { pathname } = useLocation(); const { logout, user: u } = useAuth(); const [open, setOpen] = useState(false); const [menu, setMenu] = useState(false); const { data: notifs, reload } = useApi('/notifications'); const items = (notifs || []).map(n => ({ id: n.id, text: n.text, time: ago(n.at), to: n.link || '/', unread: n.unread })); const ref = useRef(null)
  useEffect(() => { const t = setInterval(reload, 60000); return () => clearInterval(t) }, [reload])
  useEffect(() => { const f = e => ref.current && !ref.current.contains(e.target) && setOpen(false); document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f) }, [])
  useEffect(() => { setMenu(false); setOpen(false) }, [pathname])
  const cur = portalNav.flatMap(g => g.items).find(i => i.to !== '/' && pathname.startsWith(i.to)); const title = cur?.label ?? 'Home'; const unread = items.filter(n => n.unread).length
  return (<div className="shell">{menu && <div className="scrim" onClick={() => setMenu(false)} />}
    <aside className={`side ${menu ? 'open' : ''}`}><div style={{ padding: '0 12px 8px' }}><Logo /></div>
      {portalNav.map(g => ({ ...g, items: g.items.filter(i => !i.perm || u.permissions.includes(i.perm)) })).filter(g => g.items.length).map(g => (<div key={g.group}><div className="grp">{g.group}</div>{g.items.map(({ to, label, icon: I, ext }) => (<NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `nav ${isActive ? 'active' : ''}`}>
        <I size={18} strokeWidth={1.75} />{label}{ext && <ExternalLink size={14} strokeWidth={1.75} style={{ marginLeft: 'auto' }} />}</NavLink>))}</div>))}</aside>
    <div><header className="topbar"><div className="row" style={{ gap: 8, minWidth: 0 }}><button className="btn btn-ghost menu-btn" aria-label="Abrir menu" onClick={() => setMenu(true)}><Menu size={20} strokeWidth={1.75} /></button><span className="meta">{title}</span></div>
      <HeaderSearch />
      <div className="user"><ThemeToggle /><div ref={ref} style={{ position: 'relative' }}>
        <button className="bell" aria-label={`Notificações${unread ? `, ${unread} não lidas` : ''}`} aria-expanded={open} onClick={() => setOpen(o => !o)}><Bell size={20} strokeWidth={1.75} />{unread > 0 && <i />}</button>
        {open && <NotificationPanel items={items} onClose={() => setOpen(false)} onRead={id => api(`/notifications/${id}/read`, { method: 'POST' }).then(reload).catch(() => {})} onReadAll={() => api('/notifications/read-all', { method: 'POST' }).then(reload).catch(() => {})} />}</div>
        <Avatar nick={u.nick} /><div className="user-id"><div style={{ fontWeight: 600 }}>{u.nick}</div><div className="meta">{u.rank || 'Sem patente'}</div></div><button className="btn btn-ghost btn-sm" aria-label="Sair" title="Sair" onClick={logout}><LogOut size={18} strokeWidth={1.75} /></button></div></header>
      <main className="content"><Outlet /></main></div></div>)
}
