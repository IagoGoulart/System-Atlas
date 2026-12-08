import { useState } from 'react'; import { Check, X, Inbox } from 'lucide-react'
import { Avatar, Badge, ConfirmModal, Empty, PageHeader, Tabs, useToast } from '../../components/ui/index.js'; import AsyncView from '../../components/AsyncView.jsx'; import { useApi } from '../../hooks/useApi.js'; import { api } from '../../services/api.js'; import { ago } from '../../utils/format.js'
const T = { cadastro: ['Cadastro', 'blue'], aval: ['Aval', 'amber'], nick: ['Troca de nick', 'blue'] }
export default function Requests() {
  const toast = useToast(); const { data, loading, error, reload } = useApi('/requests'); const [tab, setTab] = useState('all'); const [sel, setSel] = useState(null)
  const items = data || []; const list = items.filter(r => tab === 'all' || r.type === tab); const n = t => items.filter(r => t === 'all' || r.type === t).length
  const done = async () => { try { await api(`/requests/${encodeURIComponent(sel.r.ref)}/decision`, { method: 'POST', body: { approve: sel.ok } }); toast(sel.ok ? 'Solicitação aprovada.' : 'Solicitação recusada.'); setSel(null); reload() } catch (e) { toast(e.message, 'error'); setSel(null) } }
  return (<><PageHeader title="Solicitações pendentes" desc="Aprove ou recuse com um clique." />
    <Tabs value={tab} onChange={setTab} tabs={[['all', 'Todas'], ['cadastro', 'Cadastros pendentes'], ['aval', 'Pedidos de aval'], ['nick', 'Trocas de nickname']].map(([id, label]) => ({ id, label, count: n(id) }))} />
    <AsyncView loading={loading} error={error} reload={reload}>{list.length ? <div className="stack">{list.map(r => <div className="card row" key={r.ref}><Avatar nick={r.nick} size={48} /><div className="grow"><div className="row"><strong>{r.nick}</strong><Badge tone={T[r.type][1]}>{T[r.type][0]}</Badge></div><div style={{ margin: '2px 0' }}>{r.text}</div><span className="meta">{ago(r.at)}</span></div>
      <button className="btn btn-soft-red" onClick={() => setSel({ r, ok: false })}><X size={16} strokeWidth={1.75} />Recusar</button><button className="btn btn-ok" onClick={() => setSel({ r, ok: true })}><Check size={16} strokeWidth={1.75} />Aprovar</button></div>)}</div>
      : <Empty icon={Inbox} title="Nenhuma solicitação pendente" text="Quando alguém pedir aval, troca de nick ou cadastro, aparecerá aqui." />}</AsyncView>
    <ConfirmModal open={!!sel} onClose={() => setSel(null)} title={sel?.ok ? 'Aprovar solicitação' : 'Recusar solicitação'} confirmLabel={sel?.ok ? 'Aprovar' : 'Recusar'} tone={sel?.ok ? 'ok' : 'danger'} onConfirm={done}>
      {sel && <p style={{ margin: 0 }}>{sel.ok ? 'Aprovar' : 'Recusar'} a solicitação de <strong>{sel.r.nick}</strong>? {sel.r.text}{sel.r.type === 'cadastro' && sel.ok ? ' Ele entra como Soldado.' : ''}</p>}</ConfirmModal></>)
}
