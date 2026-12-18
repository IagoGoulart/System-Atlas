import { Inbox } from 'lucide-react'
export default function Empty({ icon: I = Inbox, title, text, action }) { return <div className="card empty"><I size={32} strokeWidth={1.75} /><h2>{title}</h2>{text && <p style={{ margin: 0, maxWidth: 360 }}>{text}</p>}{action}</div> }
