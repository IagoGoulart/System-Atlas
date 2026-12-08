export const fmt = iso => iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : ''
export const prof = n => `/militares/${encodeURIComponent(n)}`
export const ago = iso => { const m = Math.floor((Date.now() - new Date(iso)) / 60000); if (m < 1) return 'agora'; if (m < 60) return `há ${m} min`; const h = Math.floor(m / 60); if (h < 24) return `há ${h} h`; const d = Math.floor(h / 24); return d === 1 ? 'ontem' : `há ${d} dias` }
export const fmtDate = iso => iso ? new Date(iso).toLocaleDateString('pt-BR') : ''
export const monthLabel = m => { const [y, mm] = m.split('-'); return new Date(Number(y), Number(mm) - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) }
export const daysLeft = iso => Math.max(0, Math.ceil((new Date(iso) - Date.now()) / 86400000))
