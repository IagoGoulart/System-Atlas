// Ilustração isométrica provisória. TODO(estagiário): trocar por a imagem real da publicação (campo `image` da API).
export default function IsoArt({ color = 'var(--primary)' }) {
  return <div className="iso"><svg viewBox="0 0 120 80" width="55%" aria-hidden="true"><path d="M60 12 100 34 60 56 20 34Z" style={{ fill: color }} opacity=".9" /><path d="M20 34 60 56 60 74 20 52Z" style={{ fill: color }} opacity=".6" /><path d="M100 34 60 56 60 74 100 52Z" style={{ fill: color }} opacity=".4" /></svg></div>
}
