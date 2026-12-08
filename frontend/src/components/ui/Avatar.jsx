import { useState } from 'react'; import { User } from 'lucide-react'
const base = 'https://www.habbo.com.br/habbo-imaging/avatarimage'
// variant: 'bust' (busto/cabeça) | 'full' (corpo inteiro). Fallback: silhueta neutra.
export default function Avatar({ nick, variant='bust', size=40 }) {
  const [failed, setFailed] = useState(false); const full = variant === 'full'
  const src = `${base}?user=${encodeURIComponent(nick||'')}&direction=2&head_direction=3&action=std&gesture=sml&size=${full?'l':'m'}${full?'':'&headonly=1'}`
  return (<span className={`avatar ${full?'avatar-full':'avatar-bust'}`} style={full?{}:{width:size,height:size}}>
    {failed || !nick ? <User size={full?56:size*0.5} strokeWidth={1.75} color="#9CA3AF"/> : <img src={src} alt={`Avatar de ${nick}`} onError={()=>setFailed(true)}/>}</span>)
}
