import { ChevronDown } from 'lucide-react'
export default function Select({ label, id, options, value, onChange, placeholder, error }) {
  const el = <div className="input select" style={error ? { borderColor: 'var(--red)' } : null}><select id={id} aria-label={label || placeholder} value={value} onChange={e => onChange(e.target.value)}>{placeholder != null && <option value="">{placeholder}</option>}{options.map(o => <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</option>)}</select><ChevronDown size={16} strokeWidth={1.75} /></div>
  return label ? <div className="field"><label htmlFor={id}>{label}</label>{el}{error && <span className="err">{error}</span>}</div> : el
}
