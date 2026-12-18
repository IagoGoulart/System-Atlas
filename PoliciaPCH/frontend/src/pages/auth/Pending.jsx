import { Link } from 'react-router-dom'; import { CheckCircle2, Clock } from 'lucide-react'; import Badge from '../../components/ui/Badge.jsx'
const steps = [['Cadastro enviado', true], ['Identidade verificada', true], ['Aprovação da administração', false]]
export default function Pending() {
  return (<div style={{ textAlign: 'center' }}><div style={{ display: 'grid', placeItems: 'center', marginBottom: 16 }}><Badge tone="amber" icon={Clock}>Pendente</Badge></div><h1>Cadastro em análise</h1>
    <p className="sub">Sua identidade foi verificada. Agora a administração máxima precisa aprovar o acesso. Você será avisado quando isso acontecer.</p>
    <div style={{ marginBottom: 24 }}>{steps.map(([t, ok]) => <div className="pstep" key={t}>{ok ? <CheckCircle2 size={20} strokeWidth={1.75} color="#15803D" /> : <Clock size={20} strokeWidth={1.75} color="#B45309" />}<span style={{ flex: 1 }}>{t}</span><span className="meta">{ok ? 'Concluído' : 'Em análise'}</span></div>)}</div>
    <Link to="/login" className="btn btn-primary btn-block">Voltar ao login</Link></div>)
}
