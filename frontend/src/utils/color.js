const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); const hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
export const isHex = s => /^#[0-9a-fA-F]{6}$/.test(s); export const shade = (h, f) => hex(rgb(h).map(v => v * (1 + f))); export const tint = (h, t) => hex(rgb(h).map(v => v + (255 - v) * t))
const lum = h => { const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }); return .2126 * r + .7152 * g + .0722 * b }
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) }
