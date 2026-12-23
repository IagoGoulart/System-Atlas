import { useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { Avatar } from './ui/index.js'
import { api } from '../services/api.js'

// Campo de nickname com sugestões. Mouse, ou setas + Enter; Esc fecha.
export default function NickSearch({ id, label, value, onChange, onSelect, error }) {
  const [result, setResult] = useState({ term: '', items: [], error: '' })
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const list = useRef(null)
  const term = value.trim()

  useEffect(() => {
    if (!term || !open) return
    let alive = true
    const timer = setTimeout(() => {
      api('/users/search?q=' + encodeURIComponent(term))
        .then(items => alive && setResult({ term, items, error: '' }))
        .catch(e => alive && setResult({ term, items: [], error: e.message }))
    }, 250)
    return () => { alive = false; clearTimeout(timer) }
  }, [term, open])

  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const searching = result.term !== term
  const items = searching ? [] : result.items
  const expanded = open && !!term

  const choose = nick => {
    setOpen(false)
    setActive(-1)
    onSelect(nick)
  }

  const onKeyDown = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!expanded) return setOpen(true)
      if (!items.length) return
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive(i => (i < 0 && step < 0 ? items.length - 1 : (i + step + items.length) % items.length))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const exact = items.find(p => p.nick.toLowerCase() === term.toLowerCase())
      const picked = items[active] || exact || (items.length === 1 ? items[0] : null)
      if (expanded && picked) choose(picked.nick)
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div className="field nick-search" onBlur={e => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <label htmlFor={id}>{label}</label>
      <div className="input">
        <Search size={16} strokeWidth={1.75} aria-hidden="true" />
        <input
          id={id}
          type="search"
          autoComplete="off"
          maxLength={30}
          placeholder="Digite parte do nickname"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={`${id}-list`}
          aria-activedescendant={expanded && items[active] ? `${id}-opt-${active}` : undefined}
          value={value}
          onFocus={() => setOpen(true)}
          onChange={e => { onChange(e.target.value); setActive(-1); setOpen(true) }}
          onKeyDown={onKeyDown}
        />
      </div>
      {error && <span className="err" role="alert">{error}</span>}
      {expanded && (
        <div className="nick-pop">
          <div id={`${id}-list`} role="listbox" aria-label="Militares encontrados" ref={list}>
            {items.map((p, i) => (
              <button
                key={p.nick}
                id={`${id}-opt-${i}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={i === active}
                className={`hs-i ${i === active ? 'on' : ''}`}
                onMouseDown={e => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(p.nick)}
              >
                <Avatar nick={p.nick} size={36} />
                <div><strong>{p.nick}</strong><div className="meta">{p.rank || 'Sem patente'}</div></div>
              </button>
            ))}
          </div>
          {searching && <p className="meta" role="status">Buscando…</p>}
          {!searching && result.error && <p className="meta" role="alert">{result.error}</p>}
          {!searching && !result.error && !items.length && <p className="meta" role="status">Nenhum militar encontrado. Confira o nickname.</p>}
          {items.length === 8 && <p className="meta">Mostrando os 8 primeiros. Digite mais letras para refinar.</p>}
        </div>
      )}
    </div>
  )
}
