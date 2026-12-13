import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'; import Steps from '../../components/Steps.jsx'; import VerifyHabbo from '../../components/VerifyHabbo.jsx'
export default function RegisterVerify() {
  const nav = useNavigate(); const { state } = useLocation(); if (!state?.nick) return <Navigate to="/cadastro" replace />
  return (<><Steps current={2} total={2} /><h1>Verifique sua identidade</h1><p className="sub">Prove que o nickname é seu usando a missão do Habbo.</p>
    <VerifyHabbo nick={state.nick} code={state.code} purpose="cadastro" onVerified={() => nav('/cadastro/pendente')} /><p className="meta" style={{ textAlign: 'center', marginTop: 20, fontSize: 13 }}><Link to="/cadastro" className="link">Voltar</Link></p></>)
}
