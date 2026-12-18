import { Link } from 'react-router-dom'; import { ChevronRight } from 'lucide-react'
export default function Breadcrumb({ items }) { // items: [['Documentos','/documentos'],['Título']]
  return <nav className="crumb" aria-label="Breadcrumb">{items.map(([l, to], i) => <span key={l} className="row" style={{ gap: 6 }}>{i > 0 && <ChevronRight size={14} strokeWidth={1.75} />}{to ? <Link to={to}>{l}</Link> : <span>{l}</span>}</span>)}</nav>
}
