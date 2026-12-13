import { AlertCircle } from 'lucide-react'; import { Empty, Button } from './ui/index.js'
export default function AsyncView({ loading, error, reload, children }) {
  if (loading) return <div className="empty" role="status">Carregando</div>
  if (error) return <Empty icon={AlertCircle} title="Não foi possível carregar" text={error} action={<Button onClick={reload}>Tentar de novo</Button>} />
  return children
}
