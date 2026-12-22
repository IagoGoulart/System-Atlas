import { useState } from 'react'; import { Link, useLocation, useNavigate } from 'react-router-dom'; import { User, Lock, AlertCircle } from 'lucide-react'; import { Field, Button } from '../../components/ui/index.js'; import { authService } from '../../services/api.js'; import Steps from '../../components/Steps.jsx'; import { savePendingCode } from '../../utils/pendingCode.js'
const labels = ['Muito fraca', 'Fraca', 'Razoável', 'Boa', 'Forte']; const colors = ['#B91C1C', '#B91C1C', '#B45309', '#15803D', '#15803D']
export default function Register() {
  const nav = useNavigate(); const { state } = useLocation(); const [v, setV] = useState({ nick: state?.nick || '', pw: '', pw2: '' }); const [err, setErr] = useState({}); const [loading, setLoading] = useState(false); const [fail, setFail] = useState('')
  const score = v.pw ? [v.pw.length >= 8, /[A-Z]/.test(v.pw), /\d/.test(v.pw), /[^A-Za-z0-9]/.test(v.pw)].filter(Boolean).length : 0
  const set = k => e => setV({ ...v, [k]: e.target.value })
  const submit = e => { e.preventDefault(); const x = {}; if (!v.nick.trim()) x.nick = 'Informe seu nickname Habbo.'; if (v.pw.length < 8) x.pw = 'A senha precisa ter pelo menos 8 caracteres.'; if (v.pw2 !== v.pw) x.pw2 = 'As senhas não são iguais.'; setErr(x); if (Object.keys(x).length) return; setLoading(true)
    setFail(''); authService.register({ nick: v.nick.trim(), password: v.pw }).then(r => { const data = { nick: r.nick, code: r.code, expiresAt: Date.now() + r.expiresInMinutes * 60e3 }; savePendingCode(data); nav('/cadastro/verificar', { state: data }) }).catch(er => setFail(er.message)).finally(() => setLoading(false)) }
  return (<form onSubmit={submit} noValidate><Steps current={1} total={2} /><h1>Solicitar cadastro</h1><p className="sub">Informe seu nickname e crie uma senha.</p>{state?.notice && !fail && <div className="note" role="status"><AlertCircle size={20} strokeWidth={1.75} style={{ flexShrink: 0 }} />{state.notice}</div>}{fail && <div className="alert" role="alert"><AlertCircle size={20} strokeWidth={1.75} style={{ flexShrink: 0 }} />{fail}</div>}
    <Field id="nick" label="Nickname Habbo" icon={User} placeholder="Seu nickname" autoComplete="username" autoFocus value={v.nick} onChange={set('nick')} error={err.nick} />
    <Field id="pw" label="Senha" icon={Lock} type="password" autoComplete="new-password" value={v.pw} onChange={set('pw')} error={err.pw} hint="Mínimo de 8 caracteres, com letras e números." />
    {v.pw && <><div className="strength" aria-hidden="true">{[0, 1, 2, 3].map(i => <i key={i} style={i < score ? { background: colors[score] } : null} />)}</div><p className="meta" style={{ margin: '0 0 16px' }}>Força da senha: {labels[score]}</p></>}
    <Field id="pw2" label="Confirmar senha" icon={Lock} type="password" autoComplete="new-password" value={v.pw2} onChange={set('pw2')} error={err.pw2} />
    <Button type="submit" variant="primary" block loading={loading}>{loading ? 'Enviando' : 'Continuar'}</Button>
    <p className="auth-switch meta">Já tem acesso? <Link to="/login" className="link">Voltar ao login</Link></p></form>)
}
