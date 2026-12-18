import { useState } from 'react'; import { Link } from 'react-router-dom'; import { Plus, FileText, SearchX } from 'lucide-react'
import { Badge, Button, Empty, PageHeader, SearchInput, Select, Tabs } from '../../components/ui/index.js'; import AsyncView from '../../components/AsyncView.jsx'; import { useApi, useDebounced } from '../../hooks/useApi.js'; import { useAuth } from '../../context/AuthContext.jsx'; import { fmtDate } from '../../utils/format.js'
const tone = { Institucional: 'blue', Conduta: 'amber', Orientações: 'green' }; const cats = ['Institucional', 'Conduta', 'Orientações']; const SORT = { 'Mais recentes': 'recentes', 'Mais antigos': 'antigos', 'Título (A-Z)': 'titulo' }
export default function Documents() {
  const { user } = useAuth(); const [q, setQ] = useState(''); const dq = useDebounced(q, 300); const [sort, setSort] = useState('Mais recentes'); const [tab, setTab] = useState('Todos')
  const { data, loading, error, reload } = useApi(`/documents?sort=${SORT[sort]}${dq ? '&q=' + encodeURIComponent(dq) : ''}`); const all = data || []; const list = all.filter(d => tab === 'Todos' || d.category === tab)
  return (<><PageHeader title="Documentos" desc="Estatutos, regras e orientações da corporação." actions={user.permissions.includes('documents.manage') && <Link className="btn btn-primary" to="/documentos/novo"><Plus size={16} strokeWidth={1.75} />Criar documento</Link>} />
    <div className="toolbar"><SearchInput value={q} onChange={setQ} placeholder="Buscar documento" /><Select options={Object.keys(SORT)} value={sort} onChange={setSort} label="Ordenar" /></div>
    <Tabs value={tab} onChange={setTab} tabs={['Todos', ...cats].map(t => ({ id: t, label: t, count: all.filter(d => t === 'Todos' || d.category === t).length }))} />
    <AsyncView loading={loading} error={error} reload={reload}>{list.length ? <div className="card flush">{list.map(d => <div className="list-item" key={d.id}>{d.image ? <img className="thumb" src={d.image} alt="" /> : <span className="ic"><FileText size={20} strokeWidth={1.75} /></span>}
      <div className="grow"><strong>{d.title}</strong><div className="meta">{fmtDate(d.date)} por {d.by}</div></div><Badge tone={tone[d.category]}>{d.category}</Badge><Link className="btn" to={`/documentos/${d.id}`}>Abrir</Link></div>)}</div>
      : dq || tab !== 'Todos' ? <Empty icon={SearchX} title="Nenhum documento encontrado" text="Tente outro termo ou escolha outra categoria." action={<Button onClick={() => { setQ(''); setTab('Todos') }}>Limpar filtros</Button>} />
      : <Empty icon={FileText} title="Nenhum documento ainda" text="Os documentos criados aparecerão aqui." />}</AsyncView></>)
}
