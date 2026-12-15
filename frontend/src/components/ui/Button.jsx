import { Loader2 } from 'lucide-react'
export default function Button({ variant = 'default', block, icon: Icon, loading, children, ...p }) {
  const cls = ['btn', variant === 'primary' && 'btn-primary', variant === 'ghost' && 'btn-ghost', block && 'btn-block', p.className].filter(Boolean).join(' ')
  return <button type="button" {...p} disabled={p.disabled || loading} aria-busy={loading || undefined} className={cls}>{loading ? <Loader2 size={16} strokeWidth={1.75} className="spin" /> : Icon && <Icon size={16} strokeWidth={1.75} />}{children}</button>
}
