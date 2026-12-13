import { useState } from 'react'; import { Link } from 'react-router-dom'; import { SearchX } from 'lucide-react'
import { Avatar, Badge, Button, Empty, PageHeader, SearchInput, Select } from '../../components/ui/index.js'; import AsyncView from '../../components/AsyncView.jsx'; import { useApi, useDebounced } from '../../hooks/useApi.js'; import { prof } from '../../utils/format.js'
export default function Militares() {
  const [q, setQ] = useState(''); const [r, setR] = useState(''); const [d, setD] = useState(''); const dq = useDebounced(q, 300)
  const qs = new URLSearchParams({ ...(dq && { q: dq }), ...(r && { rank: r }), ...(d && { division: d }) }).toString()
  const { data, loading, error, reload } = useApi('/users' + (qs ? '?' + qs : '')); const { data: ranks } = useApi('/ranks'); const { data: divs } = useApi('/divisions')
  const list = data || []; const groups = [...(ranks || [])].sort((a, b) => b.order - a.order).map(rk => [rk.name, list.filter(p => p.rank === rk.name)]).filter(([, m]) => m.length) // todos os grupos abertos
  return (<><PageHeader title="Militares" desc="Todos os militares, agrupados por patente." />
    <div className="toolbar"><SearchInput value={q} onChange={setQ} placeholder="Buscar por nickname" /><Select label="Patente" placeholder="Todas as patentes" options={(ranks || []).map(x => x.name)} value={r} onChange={setR} /><Select label="Divisão" placeholder="Todas as divisões" options={(divs || []).map(x => x.name)} value={d} onChange={setD} /></div>
    <AsyncView loading={loading} error={error} reload={reload}>{groups.length ? groups.map(([rk, m]) => <section key={rk} style={{ marginBottom: 24 }}><div className="row" style={{ marginBottom: 12 }}><h2>{rk}</h2><span className="meta">{m.length} {m.length === 1 ? 'integrante' : 'integrantes'}</span></div>
      <div className="grid3">{m.map(p => <Link key={p.nick} to={prof(p.nick)} className="card row" style={{ padding: 14 }}><Avatar nick={p.nick} size={44} /><div className="grow"><strong>{p.nick}</strong><div className="meta">{p.division || 'Sem divisão'}</div></div>{p.onLeave && <Badge tone="amber">Em aval</Badge>}</Link>)}</div></section>)
      : <Empty icon={SearchX} title={q || r || d ? 'Nenhum militar encontrado' : 'Nenhum militar ainda'} text={q || r || d ? 'Tente remover algum filtro.' : 'Os militares aprovados aparecerão aqui.'} action={(q || r || d) && <Button onClick={() => { setQ(''); setR(''); setD('') }}>Limpar filtros</Button>} />}</AsyncView></>)
}
