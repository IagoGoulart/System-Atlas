import { AlertCircle } from 'lucide-react'; import { Empty, Button } from './ui/index.js'
export default function AsyncView({ loading, error, reload, children }) {
  if (loading) return <div className="skeleton-list" role="status" aria-busy="true"><span className="sr-only">Carregando</span>{[0, 1, 2].map(i => <div className="skeleton-card" aria-hidden="true" key={i}><span className="skeleton skeleton-avatar" /><div className="skeleton-lines"><span className="skeleton skeleton-line" style={{ width: '40%' }} /><span className="skeleton skeleton-line" style={{ width: '85%' }} /><span className="skeleton skeleton-line" style={{ width: '60%' }} /></div></div>)}</div>
  if (error) return <Empty icon={AlertCircle} title="Não foi possível carregar" text={error} action={<Button onClick={reload}>Tentar de novo</Button>} />
  return children
}
