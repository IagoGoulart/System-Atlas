import { useEffect, useState } from 'react'; import { ShieldCheck, Clock, AlertCircle, RefreshCw } from 'lucide-react'; import { Avatar, Button, CopyButton } from './ui/index.js'; import { authService } from '../services/api.js'
// purpose: 'cadastro' | 'recuperacao'. Chama onVerified(resposta) quando a missão do Habbo contém o código.
export default function VerifyHabbo({ nick, code, purpose, expiresAt, onVerified, onNewCode }) {
  // Conta pelo horário final (e não somando segundos): continua certo depois que o celular pausa o navegador.
  const [now, setNow] = useState(Date.now()); useEffect(() => { const tick = () => setNow(Date.now()); tick(); const t = setInterval(tick, 1000); document.addEventListener('visibilitychange', tick); return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick) } }, [expiresAt])
  const left = Math.max(0, Math.ceil(((expiresAt || 0) - now) / 1000)); const expired = left === 0
  const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
  const [loading, setLoading] = useState(false); const [error, setError] = useState('')
  const verify = async () => { setLoading(true); setError(''); try { onVerified(await authService.verify(nick, purpose)) } catch (e) { setError(e.message) } finally { setLoading(false) } }
  return (<>{error && <div className="alert" role="alert"><AlertCircle size={20} strokeWidth={1.75} style={{ flexShrink: 0 }} />{error}</div>}
    <div style={{ display: 'grid', placeItems: 'center', marginBottom: 16 }}><Avatar nick={nick} variant="full" /><strong style={{ marginTop: 8 }}>{nick}</strong></div>
    <ol className="instr"><li>Copie o código abaixo.</li><li>No Habbo, apague sua missão, cole só o código e <strong>salve</strong>.</li><li>Volte aqui e clique em verificar.</li></ol>
    <div className="code-box">{code}</div><div className="row" style={{ justifyContent: 'center', margin: '8px 0 12px' }}><span className="meta row" style={{ gap: 4 }}><Clock size={14} strokeWidth={1.75} />{expired ? 'Código expirado. Gere um novo para continuar.' : `Expira em ${time}`}</span></div>
    <div className="stack" style={{ gap: 12 }}>{expired ? <Button variant="primary" block icon={RefreshCw} onClick={() => { setError(''); onNewCode() }}>Gerar novo código</Button>
      : <><CopyButton label="Copiar código" text={code} /><Button variant="primary" block icon={ShieldCheck} loading={loading} onClick={verify}>{loading ? 'Verificando' : 'Verificar identidade'}</Button></>}</div></>)
}
