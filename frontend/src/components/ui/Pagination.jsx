export default function Pagination({ page, total, onChange }) {
  if (total < 2) return null
  return <nav className="pager" aria-label="Paginação">{Array.from({ length: total }, (_, i) => i + 1).map(n => <button key={n} className={`pg ${n === page ? 'on' : ''}`} aria-current={n === page ? 'page' : undefined} onClick={() => onChange(n)}>{n}</button>)}</nav>
}
