// Texto da tela de login. Usado na própria tela e na prévia das Configurações, para as duas ficarem iguais.
export default function LoginIntro({ title, text }) {
  return (
    <>
      <p className="auth-eyebrow"><span /> PORTAL INSTITUCIONAL</p>
      <h2 className="login-title">{title?.trim() || 'Sua jornada na corporação, em um só lugar.'}</h2>
      <p className="lead login-text">{text?.trim() || 'Acompanhe sua trajetória, encontre informações oficiais e mantenha tudo em movimento.'}</p>
    </>
  )
}
