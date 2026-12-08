import { Eye, Ban } from 'lucide-react'; import { OPS } from '../config/operations.js'; import { Avatar, Badge, Button } from './ui/index.js'; import { fmt } from '../utils/format.js'
// Mesmo card horizontal para as 7 listagens. `onAnnul` só é passado para a Administração Máxima.
export default function OperationCard({ r, onMore, onAnnul }) {
  const o = OPS[r.kind]; const done = !!r.annulledAt
  return (<article className="card op" style={done ? { opacity: .75 } : null}><div className="op-top"><Avatar nick={r.target} size={56} /><div className="grow"><strong>{r.target}</strong><div className="meta">{r.rank}</div></div>
    {done && <Badge tone="amber" icon={Ban}>Anulada</Badge>}<Badge tone={o.tone} icon={o.icon}>{o.one}</Badge></div>
    <div className="op-detail" style={done ? { textDecoration: 'line-through' } : null}>{r.detail}</div><p className="op-comment">{r.comment}</p>
    <div className="op-foot"><div className="row"><Avatar nick={r.by} size={28} /><div><div style={{ fontWeight: 500 }}>{r.by}</div><div className="meta">{fmt(r.at)}</div></div></div>
      <div className="row">{onAnnul && !done && <button className="btn btn-soft-red" onClick={() => onAnnul(r)}><Ban size={16} strokeWidth={1.75} />Anular</button>}<Button icon={Eye} onClick={() => onMore(r)}>Mostrar mais</Button></div></div></article>)
}
