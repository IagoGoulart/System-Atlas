export default function Steps({ current, total, label }) {
  const description = label || `Etapa ${current} de ${total}`

  return (
    <div className="steps">
      <div
        className="bars"
        role="progressbar"
        aria-label="Progresso do fluxo"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={current}
        aria-valuetext={`Etapa ${current} de ${total}`}
        style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: total }, (_, index) => (
          <i key={index} className={index < current ? 'on' : ''} aria-hidden="true" />
        ))}
      </div>
      <span className="meta">{description}</span>
    </div>
  )
}
