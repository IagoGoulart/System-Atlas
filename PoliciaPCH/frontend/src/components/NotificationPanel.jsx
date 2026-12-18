import { useNavigate } from 'react-router-dom'; import { CheckCheck, BellOff, Bell } from 'lucide-react'; import Avatar from './ui/Avatar.jsx'
export default function NotificationPanel({ items, onRead, onReadAll, onClose }) {
  const nav = useNavigate()
  return (<div className="notif" role="dialog" aria-label="Notificações">
    <div className="row between" style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)' }}><h2 style={{ fontSize: 16 }}>Notificações</h2>
      <button className="btn btn-ghost btn-sm" onClick={onReadAll}><CheckCheck size={16} strokeWidth={1.75} />Marcar todas como lidas</button></div>
    {items.length ? items.map(n => <button key={n.id} className={`notif-i ${n.unread ? 'unread' : ''}`} onClick={() => { onRead(n.id); nav(n.to); onClose() }}>
      {n.nick ? <Avatar nick={n.nick} size={36} /> : <span className="ic" style={{ width: 36, height: 36 }}><Bell size={18} strokeWidth={1.75} /></span>}<div className="grow"><div>{n.text}</div><div className="meta">{n.time}</div></div>{n.unread && <span className="dot" aria-label="Não lida" />}</button>)
      : <div className="empty"><BellOff size={28} strokeWidth={1.75} /><span>Você não tem notificações.</span></div>}</div>)
}
