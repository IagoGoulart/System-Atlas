import { useParams, Link } from 'react-router-dom'; import { AlertCircle, Pencil } from 'lucide-react'; import { Avatar, Badge, Breadcrumb } from '../../components/ui/index.js'; import IsoArt from '../../components/IsoArt.jsx'; import AsyncView from '../../components/AsyncView.jsx'
import { useApi } from '../../hooks/useApi.js'; import { useAuth } from '../../context/AuthContext.jsx'; import { fmtDate } from '../../utils/format.js'
export default function Publication() {
  const { id } = useParams(); const { user } = useAuth(); const { data: p, loading, error, reload } = useApi(`/publications/${id}`)
  return (<AsyncView loading={loading} error={error} reload={reload}>{p && <><Breadcrumb items={[['Home', '/'], ['Acontece na Polícia', '/'], [p.title]]} />
    <div className="page-head"><div><div className="row" style={{ marginBottom: 8 }}><span className="meta">{fmtDate(p.date)}</span>{p.important && <Badge tone="amber" icon={AlertCircle}>Importante</Badge>}</div><h1>{p.title}</h1></div>
      {user.permissions.includes('publications.manage') && <Link className="btn" to={`/publicacoes/${p.id}/editar`}><Pencil size={16} strokeWidth={1.75} />Editar</Link>}</div>
    <div className="row" style={{ marginBottom: 20 }}><Avatar nick={p.author} size={36} /><div><strong>{p.author}</strong><div className="meta">Publicado por</div></div></div>
    <div className="card flush" style={{ overflow: 'hidden', marginBottom: 24 }}>{p.image ? <img src={p.image} alt="" style={{ width: '100%', display: 'block' }} /> : <IsoArt />}</div><div className="prose" dangerouslySetInnerHTML={{ __html: p.body }} /></>}</AsyncView>)
}
