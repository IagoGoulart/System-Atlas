import { Link } from 'react-router-dom'; import { Lock } from 'lucide-react'
export default function AccessDenied() {
  return <div className="card empty"><Lock size={32} strokeWidth={1.75} /><h2>Acesso negado</h2><p style={{ margin: 0, maxWidth: 380 }}>Você não tem permissão para ver esta área. Fale com a administração se acha que isso é um engano.</p><Link className="btn" to="/">Voltar ao início</Link></div>
}
