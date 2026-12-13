import { ArrowRight, Eye, Ban } from 'lucide-react'
import { OPS } from '../config/operations.js'
import { Avatar, Badge, Button } from './ui/index.js'
import { fmt } from '../utils/format.js'

// `onAnnul` só é passado para a Administração Máxima.
export default function OperationCard({ r, onMore, onAnnul }) {
  const o = OPS[r.kind]
  const done = !!r.annulledAt
  const rankParts = ['promocoes', 'rebaixamentos'].includes(r.kind)
    ? String(r.detail || '').split(/\s*→\s*/, 2)
    : []
  const rankChange = rankParts.length === 2 && rankParts.every(Boolean)

  return (
    <article className={`card op operation-post${done ? ' is-annulled' : ''}`}>
      <div className="op-top operation-post__header">
        <Avatar nick={r.target} size={48} />
        <div className="grow">
          <strong>{r.target}</strong>
          <div className="meta">{r.rank}</div>
        </div>
        <div className="operation-post__badges">
          {done && <Badge tone="amber" icon={Ban}>Anulada</Badge>}
          <Badge tone={o.tone} icon={o.icon}>{o.one}</Badge>
        </div>
      </div>
      <div className="operation-post__body">
        {rankChange ? (
          <div
            className={`operation-post__rank-change ${r.kind}`}
            role="group"
            aria-label={`Mudança de patente: ${rankParts[0]} para ${rankParts[1]}`}
          >
            <span className="operation-post__rank">{rankParts[0]}</span>
            <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
            <span className="operation-post__rank operation-post__rank--new">{rankParts[1]}</span>
          </div>
        ) : (
          <div className="op-detail">{r.detail}</div>
        )}
        <p className="op-comment">{r.comment}</p>
      </div>
      <div className="op-foot operation-post__footer">
        <div className="row operation-post__author">
          <Avatar nick={r.by} size={28} />
          <div>
            <div style={{ fontWeight: 500 }}>{r.by}</div>
            <div className="meta">{fmt(r.at)}</div>
          </div>
        </div>
        <div className="row operation-post__actions">
          {onAnnul && !done && (
            <button className="btn btn-soft-red operation-post__annul" onClick={() => onAnnul(r)}>
              <Ban size={16} strokeWidth={1.75} />Anular
            </button>
          )}
          <Button icon={Eye} onClick={() => onMore(r)}>Ver detalhes</Button>
        </div>
      </div>
    </article>
  )
}
