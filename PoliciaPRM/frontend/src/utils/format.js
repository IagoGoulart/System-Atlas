function parseValidDate(value) {
  if (value == null || value === '') return null

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value
  }

  const raw = String(value).trim()
  if (!raw) return null

  // Evita deslocamento de -1 dia no fuso horário para datas puras YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [year, month, day] = raw.split('-').map(Number)
    const local = new Date(year, month - 1, day)
    return local.getFullYear() === year &&
      local.getMonth() === month - 1 &&
      local.getDate() === day
      ? local
      : null
  }

  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

export const fmt = iso => {
  const date = parseValidDate(iso)
  return date ? date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—'
}

export const prof = n => `/militares/${encodeURIComponent(n)}`

export const ago = iso => {
  const date = parseValidDate(iso)
  if (!date) return '—'
  const m = Math.floor((Date.now() - date.getTime()) / 60000)
  if (m < 1) return 'agora'
  if (m < 60) return `há ${m} min`
  const h = Math.floor(m / 60)
  if (h < 24) return `há ${h} h`
  const d = Math.floor(h / 24)
  return d === 1 ? 'ontem' : `há ${d} dias`
}

export const fmtDate = iso => {
  const date = parseValidDate(iso)
  return date ? date.toLocaleDateString('pt-BR') : '—'
}

export const monthLabel = m => {
  if (!m || !/^\d{4}-\d{2}/.test(String(m))) return '—'
  const [y, mm] = String(m).split('-')
  const date = new Date(Number(y), Number(mm) - 1, 1)
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
}

export const daysLeft = iso => {
  const date = parseValidDate(iso)
  return date ? Math.max(0, Math.ceil((date.getTime() - Date.now()) / 86400000)) : 0
}