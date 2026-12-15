import { useState } from 'react'; import { Link, useNavigate, useSearchParams } from 'react-router-dom'; import { ArrowLeft, User, ShieldAlert, Info, AlertCircle } from 'lucide-react'
import { Avatar, Breadcrumb, Button, Field, Modal, Select, useToast } from '../../components/ui/index.js'; import AccessDenied from '../../components/AccessDenied.jsx'; import { OPS } from '../../config/operations.js'
import { useApi, useDebounced } from '../../hooks/useApi.js'; import { api } from '../../services/api.js'; import { useAuth } from '../../context/AuthContext.jsx'
export default function NewOperation({ kind }) {
  const o = OPS[kind]; const nav = useNavigate(); const toast = useToast(); const [sp] = useSearchParams(); const { user } = useAuth()
  const [nick, setNick] = useState(sp.get('nick') || ''); const dn = useDebounced(nick.trim(), 250); const { data: found } = useApi(o.existing && dn ? `/users/search?q=${encodeURIComponent(dn)}` : null); const { data: ranks } = useApi('/ranks')
  const [v, setV] = useState({}); const [err, setErr] = useState({}); const [confirm, setConfirm] = useState(false); const [busy, setBusy] = useState(false); const [fail, setFail] = useState('')
  if (!user.permissions.includes(o.danger ? 'hr.dismiss' : 'hr.operations')) return <AccessDenied />
  const set = (k, x) => setV(a => ({ ...a, [k]: x })); const person = (found || []).find(p => p.nick.toLowerCase() === nick.trim().toLowerCase())
  const validate = () => { const e = {}; if (!nick.trim()) e.nick = 'Informe o nickname Habbo.'; o.fields.forEach(([k, l]) => { if (!v[k]?.trim?.()) e[k] = `Preencha: ${l.toLowerCase()}.` }); setErr(e); return !Object.keys(e).length }
  const send = async () => { setBusy(true); setFail(''); try { await api(`/operations/${kind}`, { method: 'POST', body: { nick: nick.trim(), ...v } }); toast(`${o.one} registrada com sucesso.`); nav(`/${kind}`) } catch (e) { setFail(e.message); setConfirm(false) } finally { setBusy(false) } }
  const submit = e => { e.preventDefault(); if (!validate()) return; o.danger ? setConfirm(true) : send() }
  return (<><Breadcrumb items={[[o.label, `/${kind}`], [o.newLabel]]} /><h1 style={{ marginBottom: 20 }}>{o.newLabel}</h1>
    <div className="layout2"><form className="card" onSubmit={submit} noValidate>
      {o.alert && <div className="alert" role="alert"><ShieldAlert size={20} strokeWidth={1.75} style={{ flexShrink: 0 }} />{o.alert}</div>}
      {fail && <div className="alert" role="alert"><AlertCircle size={20} strokeWidth={1.75} style={{ flexShrink: 0 }} />{fail}</div>}
      <Field id="nick" label="Nickname Habbo" icon={User} value={nick} onChange={e => setNick(e.target.value)} error={err.nick} list="ppl" placeholder="Digite o nickname" hint={o.autoProfile ? 'Escolha um militar da lista ou digite o nickname de quem ainda não tem conta: o perfil é criado automaticamente.' : o.existing ? 'Escolha um militar cadastrado.' : 'O avatar é carregado automaticamente.'} />
      {o.existing && <datalist id="ppl">{(found || []).map(p => <option key={p.nick} value={p.nick} />)}</datalist>}
      {nick.trim() && <div className="row" style={{ marginBottom: 16 }}><Avatar key={nick.trim()} nick={nick.trim()} size={56} /><div><strong>{nick.trim()}</strong>{person && <div className="meta">{person.rank}</div>}</div></div>}
      {o.fields.map(([k, l, t, opts]) => t === 'textarea' ? <div className="field" key={k}><label htmlFor={k}>{l}</label><textarea id={k} rows="4" className="textarea" value={v[k] || ''} onChange={e => set(k, e.target.value)} />{err[k] && <span className="err">{err[k]}</span>}</div>
        : t === 'text' ? <Field key={k} id={k} label={l} value={v[k] || ''} onChange={e => set(k, e.target.value)} error={err[k]} />
        : <Select key={k} id={k} label={l} placeholder="Selecione" options={t === 'rank' ? (ranks || []).map(r => r.name) : opts} value={v[k] || ''} onChange={x => set(k, x)} error={err[k]} />)}
      <div className="row" style={{ justifyContent: 'flex-end' }}><Link className="btn" to={`/${kind}`}><ArrowLeft size={16} strokeWidth={1.75} />Cancelar</Link><Button type="submit" variant="default" className={o.danger ? 'btn-danger' : 'btn-primary'} loading={busy && !o.danger}>{o.danger ? 'Revisar e confirmar' : `Registrar ${o.one.toLowerCase()}`}</Button></div></form>
      <aside className="card note" style={{ display: 'flex', alignItems: 'flex-start' }}><Info size={20} strokeWidth={1.75} style={{ flexShrink: 0 }} /><div><strong>Antes de registrar</strong><p style={{ margin: '4px 0 0' }}>{o.help}</p></div></aside></div>
    <Modal open={confirm} onClose={() => setConfirm(false)} title={`Confirmar ${o.one.toLowerCase()}`} footer={<><Button onClick={() => setConfirm(false)}>Voltar e revisar</Button><Button className="btn-danger" loading={busy} onClick={send}>Confirmar {o.one.toLowerCase()}</Button></>}>
      <p style={{ marginTop: 0 }}>Você vai registrar <strong>{o.one.toLowerCase()}</strong> para <strong>{nick}</strong>. {o.alert}</p><p className="meta" style={{ marginBottom: 0 }}>Esta ação fica registrada na auditoria. Só a Administração Máxima pode anulá-la depois.</p></Modal></>)
}
