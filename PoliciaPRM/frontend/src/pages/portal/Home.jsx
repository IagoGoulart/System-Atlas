import { useState } from 'react'; import { Link } from 'react-router-dom'; import { CheckCircle2, CalendarPlus, UserCog, Search, FileText, Terminal, User, ArrowRight, AlertCircle, Plus, Newspaper } from 'lucide-react'
import { Avatar, Badge, Button, Empty, Field, Modal, Pagination, useToast } from '../../components/ui/index.js'; import IsoArt from '../../components/IsoArt.jsx'; import AsyncView from '../../components/AsyncView.jsx'
import { useApi } from '../../hooks/useApi.js'; import { api } from '../../services/api.js'; import { useAuth } from '../../context/AuthContext.jsx'; import { fmtDate, prof } from '../../utils/format.js'
const hour = new Date().getHours(); const greet = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'
export default function Home() {
  const { user: u } = useAuth(); const toast = useToast(); const [page, setPage] = useState(1); const [modal, setModal] = useState(null); const [v, setV] = useState({}); const [err, setErr] = useState({}); const [busy, setBusy] = useState(false)
  const { data, loading, error, reload } = useApi(`/publications?page=${page}&pageSize=3`); const pubs = data?.items || []
  const close = () => { setModal(null); setV({}); setErr({}) }
  const send = async (fields, body, msg) => { const e = {}; fields.forEach(([k, l]) => { if (!String(v[k] || '').trim()) e[k] = `Preencha: ${l.toLowerCase()}.` }); setErr(e); if (Object.keys(e).length) return
    setBusy(true); try { await api('/requests', { method: 'POST', body }); toast(msg); close() } catch (x) { toast(x.message, 'error') } finally { setBusy(false) } }
  const quick0 = [[CalendarPlus, 'Pedir Aval', 'Solicite dias de afastamento', () => setModal('aval')], [UserCog, 'Pedir Troca de Nick', 'Atualize seu nickname', () => setModal('nick')],
    [Search, 'Pesquisar Militar', 'Encontre qualquer militar', '/pesquisar'], [FileText, 'Documentos', 'Estatutos e orientações', '/documentos'], [Terminal, 'Avaliação', 'Falas prontas para aulas', '/scripts'], [User, 'Meu Perfil', 'Veja seu histórico', prof(u.nick)]]
  const quick = quick0.filter(x => x[1] !== 'Avaliação' || u.permissions.includes('scripts.view'))
  const area = (id, label, k) => <div className="field"><label htmlFor={id}>{label}</label><textarea id={id} className="textarea" rows="3" value={v[k] || ''} onChange={e => setV({ ...v, [k]: e.target.value })} />{err[k] && <span className="err">{err[k]}</span>}</div>
  return (<>
    <div className="page-head"><h1>{greet}, {u.name || u.nick}.</h1><span className="meta">{new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span></div>
    <div className="card profile-top" style={{ marginBottom: 24 }}><Avatar nick={u.nick} variant="full" />
      <div className="grow"><div className="row"><h2>{u.nick}</h2><Badge tone="green" icon={CheckCircle2}>Ativo no System</Badge></div>{u.name && <div className="meta" style={{ marginBottom: 16 }}>{u.name}</div>}
        <div className="meta3" style={{ marginTop: u.name ? 0 : 16 }}>{[['Patente', u.rank || 'Sem patente'], ['Divisão', u.division || 'Sem divisão'], ['Cargo divisional', u.divisionRole || '-']].map(([k, x]) => <div key={k}><div className="meta">{k}</div><div style={{ fontWeight: 600 }}>{x}</div></div>)}</div></div>
      <Link className="btn" to={prof(u.nick)}>Meu perfil</Link></div>
    <h2 style={{ marginBottom: 12 }}>Acessos rápidos</h2>
    <div className="grid3" style={{ marginBottom: 32 }}>{quick.map(([I, t, d, a]) => { const inner = <><span className="ic"><I size={20} strokeWidth={1.75} /></span><span><strong>{t}</strong><div className="meta">{d}</div></span></>
      return typeof a === 'string' ? <Link key={t} to={a} className="card qa">{inner}</Link> : <button key={t} className="card qa" onClick={a}>{inner}</button> })}</div>
    <div className="row between" style={{ marginBottom: 12 }}><h2>Acontece na Polícia</h2>{u.permissions.includes('publications.manage') && <Link className="btn btn-primary" to="/publicacoes/nova"><Plus size={16} strokeWidth={1.75} />Nova publicação</Link>}</div>
    <AsyncView loading={loading} error={error} reload={reload}>{pubs.length ? <><div className="grid3">{pubs.map(p => <article key={p.id} className="card pub">{p.image ? <img src={p.image} alt="" style={{ width: '100%', aspectRatio: '16/9', objectFit: 'cover' }} /> : <IsoArt />}<div className="pub-b">
      <div className="row between"><span className="meta">{fmtDate(p.date)}</span>{p.important && <Badge tone="amber" icon={AlertCircle}>Importante</Badge>}</div><h2 style={{ fontSize: 16 }}>{p.title}</h2><p style={{ margin: 0, color: 'var(--muted)' }}>{p.summary}</p>
      <Link to={`/publicacoes/${p.id}`} className="row" style={{ color: 'var(--primary)', fontWeight: 600 }}>Ler publicação<ArrowRight size={16} strokeWidth={1.75} /></Link></div></article>)}</div><Pagination page={page} total={data.pages} onChange={setPage} /></>
      : <Empty icon={Newspaper} title="Nenhuma publicação ainda" text="As novidades da polícia aparecerão aqui." />}</AsyncView>
    <Modal open={modal === 'aval'} onClose={close} title="Pedir aval" footer={<><Button onClick={close}>Cancelar</Button><Button variant="primary" loading={busy} onClick={() => send([['days', 'Quantidade de dias'], ['reason', 'Motivo']], { type: 'aval', days: Number(v.days), reason: (v.reason || '').trim() }, 'Pedido de aval enviado.')}>Enviar pedido</Button></>}>
      <Field id="days" label="Quantidade de dias" type="number" min="1" max="60" value={v.days || ''} onChange={e => setV({ ...v, days: e.target.value })} error={err.days} hint="De 1 a 60 dias." />{area('reason', 'Motivo', 'reason')}</Modal>
    <Modal open={modal === 'nick'} onClose={close} title="Pedir troca de nick" footer={<><Button onClick={close}>Cancelar</Button><Button variant="primary" loading={busy} onClick={() => send([['nn', 'Novo nickname'], ['reason', 'Motivo']], { type: 'nick', newNick: (v.nn || '').trim(), reason: (v.reason || '').trim() }, 'Pedido de troca de nick enviado.')}>Enviar pedido</Button></>}>
      <Field id="cur" label="Nickname atual" value={u.nick} readOnly disabled /><Field id="nn" label="Novo nickname" value={v.nn || ''} onChange={e => setV({ ...v, nn: e.target.value })} error={err.nn} hint="Use exatamente o nick que está no Habbo. Ele precisa ser da mesma conta." />{area('reason2', 'Motivo', 'reason')}</Modal></>)
}
