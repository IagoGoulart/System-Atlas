import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { ArrowLeft, Coins, Menu } from 'lucide-react'
import Logo from '../components/Logo.jsx'

export default function FinanceLayout() {
  const { pathname } = useLocation()
  const [menu, setMenu] = useState(false)
  useEffect(() => setMenu(false), [pathname])

  return <div className="shell admin">
    {menu && <div className="scrim" onClick={() => setMenu(false)} />}
    <aside className={`side admin ${menu ? 'open' : ''}`}>
      <span className="admin-tag">MÓDULO FINANCEIRO</span>
      <div style={{ padding: '0 12px 16px' }}><Logo dark /></div>
      <NavLink to="/financeiro" end className={({ isActive }) => `nav ${isActive ? 'active' : ''}`}>
        <Coins size={18} strokeWidth={1.75} />Finanças
      </NavLink>
      <Link to="/" className="btn back-btn"><ArrowLeft size={16} strokeWidth={1.75} />Voltar ao System</Link>
    </aside>
    <div>
      <header className="admin-top">
        <button className="btn btn-ghost menu-btn" aria-label="Abrir menu" onClick={() => setMenu(true)}><Menu size={20} strokeWidth={1.75} /></button>
        <span className="meta">Painel financeiro</span>
      </header>
      <main className="content"><Outlet /></main>
    </div>
  </div>
}
