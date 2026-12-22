import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'; import Steps from '../../components/Steps.jsx'; import VerifyHabbo from '../../components/VerifyHabbo.jsx'; import { clearPendingCode, loadPendingCode } from '../../utils/pendingCode.js'
export default function RegisterVerify() {
  const nav = useNavigate(); const location = useLocation(); const state = location.state || loadPendingCode(); if (!state?.nick) return <Navigate to="/cadastro" replace />
  return (<><Steps current={2} total={2} /><h1>Verifique sua identidade</h1><p className="sub">Prove que o nickname é seu usando a missão do Habbo.</p>
    <VerifyHabbo nick={state.nick} code={state.code} purpose="cadastro" expiresAt={state.expiresAt} onVerified={() => { clearPendingCode(); nav('/cadastro/pendente') }}
      onNewCode={() => { clearPendingCode(); nav('/cadastro', { state: { nick: state.nick, notice: 'Digite a mesma senha para gerar um novo código.' } }) }} /><p className="auth-switch meta"><Link to="/cadastro" className="link">Voltar</Link></p></>)
}
