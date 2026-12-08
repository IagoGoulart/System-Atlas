import { useState } from 'react'; import { Link, useSearchParams } from 'react-router-dom'; import { Plus, SearchX } from 'lucide-react'
import { Button, Empty, Modal, PageHeader, SearchInput, useToast } from '../../components/ui/index.js'; import OperationCard from '../../components/OperationCard.jsx'; import AsyncView from '../../components/AsyncView.jsx'
import { OPS } from '../../config/operations.js'; import { useApi, useDebounced } from '../../hooks/useApi.js'; import { api } from '../../services/api.js'; import { useAuth } from '../../context/AuthContext.jsx'; import { fmt, monthLabel } from '../../utils/format.js'
export default function Operations({ kind }) {
  const o = OPS[kind]; const { user } = useAuth(); const toast = useToast(); const [q, setQ] = useState(''); const dq = useDebounced(q, 300); const [sel, setSel] = useState(null); const [an, setAn] = useState(null); const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false)
  const [sp, setSp] = useSearchParams(); const month = sp.get('month') || ''; const qsx = new URLSearchParams({ ...(dq && { q: dq }), ...(month && { month }) }).toString()
  const { data, loading, error, reload } = useApi(`/operations/${kind}${qsx ? '?' + qsx : ''}`); const list = data || []
  const canNew = user.permissions.includes(o.danger ? 'hr.dismiss' : 'hr.operations')
  const annul = async () => { setBusy(true); try { const r = await api(`/operations/${an.id}/annul`, { method: 'POST', body: { reason: reason.trim() } }); toast('Operação anulada.' + (r.notes?.length ? ' ' + r.notes.join(' ') : '')); setAn(null); setReason(''); reload() } catch (e) { toast(e.message, 'error') } finally { setBusy(false) } }
  return (<><PageHeader title={o.label} desc={o.desc} actions={canNew && <Link className="btn btn-primary" to={`/${kind}/nova`}><Plus size={16} strokeWidth={1.75} />{o.newLabel}</Link>} />
    <div className="toolbar" style={{ maxWidth: 520 }}><SearchInput value={q} onChange={setQ} placeholder="Buscar por militar ou texto" /></div>
    {month && <div className="row" style={{ marginBottom: 12 }}><button className="chip" onClick={() => setSp({})}>{monthLabel(month)} ×</button></div>}
    <AsyncView loading={loading} error={error} reload={reload}>{list.length ? <div className="stack">{list.map(r => <OperationCard key={r.id} r={r} onMore={setSel} onAnnul={user.isSuper ? x => { setReason(''); setAn(x) } : null} />)}</div>
      : dq || month ? <Empty icon={SearchX} title="Nenhum resultado" text="Tente outro termo." action={<Button onClick={() => { setQ(''); setSp({}) }}>Limpar filtros</Button>} />
      : <Empty icon={o.icon} title="Nenhum registro ainda" text={`Os registros de ${o.label.toLowerCase()} aparecerão aqui.`} action={canNew && <Link className="btn btn-primary" to={`/${kind}/nova`}>{o.newLabel}</Link>} />}</AsyncView>
    <Modal wide open={!!sel} onClose={() => setSel(null)} title={sel ? `${o.one}: ${sel.target}` : ''} footer={<Button onClick={() => setSel(null)}>Fechar</Button>}>
      {sel && <dl className="kv"><dt>Alvo</dt><dd>{sel.target}</dd><dt>Patente</dt><dd>{sel.rank}</dd><dt>Detalhes</dt><dd>{sel.detail}</dd>{Object.entries(sel.extra || {}).map(([k, v]) => [<dt key={k}>{k}</dt>, <dd key={k + 'v'}>{v}</dd>])}
        <dt>Justificativa</dt><dd>{sel.comment}</dd><dt>Responsável</dt><dd>{sel.by}</dd><dt>Data e hora</dt><dd>{fmt(sel.at)}</dd>{sel.annulledAt && [<dt key="a">Anulada em</dt>, <dd key="av">{fmt(sel.annulledAt)}. Motivo: {sel.annulReason}</dd>]}</dl>}</Modal>
    <Modal open={!!an} onClose={() => setAn(null)} title="Anular operação" footer={<><Button onClick={() => setAn(null)}>Cancelar</Button><button className="btn btn-danger" disabled={reason.trim().length < 3 || busy} onClick={annul}>Anular operação</button></>}>
      {an && <><p style={{ marginTop: 0 }}>Anular <strong>{an.detail}</strong> de <strong>{an.target}</strong>? Quando possível, o efeito é desfeito (por exemplo, a patente volta). A operação continua no histórico, marcada como anulada, e a anulação fica na auditoria.</p>
        <div className="field"><label htmlFor="rs">Motivo da anulação</label><textarea id="rs" className="textarea" rows="3" value={reason} onChange={e => setReason(e.target.value)} /></div></>}</Modal></>)
}
