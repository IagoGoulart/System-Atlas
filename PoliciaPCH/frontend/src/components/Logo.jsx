import { useSettings } from '../context/SettingsContext.jsx'
// Com brasão: mostra só a imagem (sem quadrado de fundo, para aceitar PNG transparente). Sem brasão: quadrado com a letra inicial.
export default function Logo({ dark }) { const { systemName, logoUrl } = useSettings(); return <div className={`logo ${dark ? 'on-dark' : ''}`}>{logoUrl ? <img className="logo-img" src={logoUrl} alt="" /> : <span className="logo-mark">{systemName.charAt(0).toUpperCase()}</span>}<span>{systemName}</span></div> }
