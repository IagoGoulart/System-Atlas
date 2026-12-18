import { useState } from 'react'; import { ShieldCheck, Clock, AlertCircle } from 'lucide-react'; import { Avatar, Button, CopyButton } from './ui/index.js'; import { authService } from '../services/api.js'
// purpose: 'cadastro' | 'recuperacao'. Chama onVerified(resposta) quando a missão do Habbo contém o código.
export default function VerifyHabbo({ nick, code, purpose, onVerified }) {
  const [loading, setLoading] = useState(false); const [error, setError] = useState('')
  const verify = async () => { setLoading(true); setError(''); try { onVerified(await authService.verify(nick, purpose)) } catch (e) { setError(e.message) } finally { setLoading(false) } }
  return (<>{error && <div className="alert" role="alert"><AlertCircle size={20} strokeWidth={1.75} style={{ flexShrink: 0 }} />{error}</div>}
    <div style={{ display: 'grid', placeItems: 'center', marginBottom: 16 }}><Avatar nick={nick} variant="full" /><strong style={{ marginTop: 8 }}>{nick}</strong></div>
    <ol className="instr"><li>Copie o código abaixo.</li><li>No Habbo, altere sua missão e cole o código.</li><li>Volte aqui e clique em verificar.</li></ol>
    <div className="code-box">{code}</div><div className="row" style={{ justifyContent: 'center', margin: '8px 0 12px' }}><span className="meta row" style={{ gap: 4 }}><Clock size={14} strokeWidth={1.75} />O código expira em 15 minutos.</span></div>
    <div className="stack" style={{ gap: 12 }}><CopyButton label="Copiar código" text={code} /><Button variant="primary" block icon={ShieldCheck} loading={loading} onClick={verify}>{loading ? 'Verificando' : 'Verificar identidade'}</Button></div></>)
}
