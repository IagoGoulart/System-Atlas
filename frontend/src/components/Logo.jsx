import { useSettings } from '../context/SettingsContext.jsx'
export default function Logo({ dark }) { const { systemName, logoUrl } = useSettings(); return <div className={`logo ${dark ? 'on-dark' : ''}`}><span className="logo-mark">{logoUrl ? <img src={logoUrl} alt="" /> : systemName.charAt(0).toUpperCase()}</span><span>{systemName}</span></div> }
