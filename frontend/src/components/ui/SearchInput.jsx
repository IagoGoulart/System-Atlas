import { Search } from 'lucide-react'
export default function SearchInput({ value, onChange, placeholder = 'Buscar', label }) {
  return <div className="input"><Search size={16} strokeWidth={1.75} /><input type="search" aria-label={label || placeholder} placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} /></div>
}
