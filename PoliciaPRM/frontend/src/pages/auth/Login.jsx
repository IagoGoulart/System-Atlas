import { useState } from 'react'; import { Link, useNavigate } from 'react-router-dom'; import { User, Lock, AlertCircle } from 'lucide-react'; import { Field, Button } from '../../components/ui/index.js'; import { useAuth } from '../../context/AuthContext.jsx'
export default function Login() {
  const nav = useNavigate(); const { login } = useAuth(); const [v, setV] = useState({ nick: '', pw: '' }); const [err, setErr] = useState({}); const [loading, setLoading] = useState(false); const [fail, setFail] = useState('')
  const submit = async e => { e.preventDefault(); const x = {}; if (!v.nick.trim()) x.nick = 'Informe seu nickname Habbo.'; if (!v.pw) x.pw = 'Informe sua senha.'; setErr(x); setFail(''); if (Object.keys(x).length) return; setLoading(true)
    try { await login(v.nick.trim(), v.pw); nav('/') } catch (er) { if (er.code === 'PENDENTE') nav('/cadastro/pendente'); else if (er.code === 'VERIFICAR') nav('/cadastro', { state: { nick: v.nick.trim(), notice: er.message } }); else setFail(er.message) } finally { setLoading(false) } }
  return (<form onSubmit={submit} noValidate><h1>Entrar</h1><p className="sub">Acesse com seu nickname do Habbo.</p>
    {fail && <div className="alert" role="alert"><AlertCircle size={20} strokeWidth={1.75} style={{ flexShrink: 0 }} />{fail}</div>}
    <Field id="nick" label="Nickname Habbo" icon={User} placeholder="Seu nickname" autoComplete="username" autoFocus value={v.nick} onChange={e => setV({ ...v, nick: e.target.value })} error={err.nick} />
    <Field id="pw" label="Senha" icon={Lock} type="password" placeholder="Sua senha" autoComplete="current-password" value={v.pw} onChange={e => setV({ ...v, pw: e.target.value })} error={err.pw} />
    <div className="auth-forgot"><Link to="/recuperar" className="link">Esqueci minha senha</Link></div>
    <Button type="submit" variant="primary" block loading={loading}>{loading ? 'Entrando' : 'Entrar'}</Button>
    <p className="auth-switch meta">Ainda não tem acesso? <Link to="/cadastro" className="link">Solicitar cadastro</Link></p></form>)
}
