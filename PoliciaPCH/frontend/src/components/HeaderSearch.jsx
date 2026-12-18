import { useState, useRef, useEffect } from 'react'; import { useNavigate } from 'react-router-dom'; import { Search, SearchX, ArrowRight } from 'lucide-react'; import { Avatar } from './ui/index.js'; import { api } from '../services/api.js'; import { prof } from '../utils/format.js'
export default function HeaderSearch() {
  const [q, setQ] = useState(''); const [open, setOpen] = useState(false); const [idx, setIdx] = useState(0); const nav = useNavigate(); const box = useRef(null); const inp = useRef(null)
  const [res, setRes] = useState([])
  useEffect(() => { const t = q.trim(); if (!t) { setRes([]); return } let alive = true; const h = setTimeout(() => api('/users/search?q=' + encodeURIComponent(t)).then(d => alive && setRes(d)).catch(() => alive && setRes([])), 250); return () => { alive = false; clearTimeout(h) } }, [q])
  useEffect(() => { const f = e => box.current && !box.current.contains(e.target) && setOpen(false)
    const k = e => { const a = document.activeElement; if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(a.tagName) && !a.isContentEditable) { e.preventDefault(); inp.current.focus() } }
    document.addEventListener('mousedown', f); window.addEventListener('keydown', k); return () => { document.removeEventListener('mousedown', f); window.removeEventListener('keydown', k) } }, [])
  const go = p => { nav(prof(p.nick)); setQ(''); setOpen(false); inp.current.blur() }
  const onKey = e => { if (e.key === 'ArrowDown') { e.preventDefault(); setIdx(i => Math.min(i + 1, res.length - 1)) } else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx(i => Math.max(i - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); if (res[idx]) go(res[idx]); else if (q.trim()) { nav('/pesquisar'); setOpen(false) } } else if (e.key === 'Escape') { setOpen(false); inp.current.blur() } }
  return (<div className="hs" ref={box} role="search"><div className="input"><Search size={16} strokeWidth={1.75} />
    <input ref={inp} type="search" placeholder="Pesquisar militar" aria-label="Pesquisar militar" role="combobox" aria-expanded={open && !!q.trim()} value={q} onFocus={() => setOpen(true)} onChange={e => { setQ(e.target.value); setIdx(0); setOpen(true) }} onKeyDown={onKey} />
    {!q && <kbd className="kbd" aria-hidden="true">/</kbd>}</div>
    {open && q.trim() && <div className="hs-pop" role="listbox">{res.length ? res.map((p, i) => <button key={p.nick} role="option" aria-selected={i === idx} className={`hs-i ${i === idx ? 'on' : ''}`} onMouseEnter={() => setIdx(i)} onClick={() => go(p)}><Avatar nick={p.nick} size={36} /><div><strong>{p.nick}</strong><div className="meta">{p.rank}</div></div></button>)
      : <div className="empty" style={{ padding: 24 }}><SearchX size={24} strokeWidth={1.75} /><span>Nenhum militar encontrado</span></div>}
      <button className="hs-i" style={{ borderTop: '1px solid var(--border)', color: 'var(--primary)', fontWeight: 600 }} onClick={() => { nav('/pesquisar'); setOpen(false) }}>Abrir pesquisa completa<ArrowRight size={16} strokeWidth={1.75} style={{ marginLeft: 'auto' }} /></button></div>}</div>)
}
