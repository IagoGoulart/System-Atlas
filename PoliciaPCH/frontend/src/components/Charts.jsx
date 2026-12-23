import { useState } from "react";
// Gráficos interativos: passe o mouse (ou use Tab) para ver o valor; passe onBar/onRow para clicar e abrir os registros.
const P = "var(--primary)";
const Tip = ({ x, y, text }) => {
  const w = text.length * 6.4 + 14;
  const tx = Math.min(Math.max(x - w / 2, 2), 418 - w);
  return (
    <g pointerEvents="none">
      <rect
        x={tx}
        y={Math.max(y - 28, 2)}
        width={w}
        height={22}
        rx="6"
        fill="#111827"
        opacity=".92"
      />
      <text
        x={tx + w / 2}
        y={Math.max(y - 28, 2) + 15}
        textAnchor="middle"
        fontSize="11"
        fill="#fff"
      >
        {text}
      </text>
    </g>
  );
};
export function AreaChart({ labels, values, h = 180, unit = "" }) {
  const [hi, setHi] = useState(null);
  const w = 420,
    p = 24,
    max = (Math.max(...values) || 1) * 1.1,
    x = (i) => p + (i * (w - 2 * p)) / Math.max(values.length - 1, 1),
    y = (v) => h - p - (v / max) * (h - 2 * p),
    pts = values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width="100%"
      role="img"
      aria-label="Gráfico de linha"
    >
      {[0, 0.5, 1].map((t) => (
        <line
          key={t}
          x1={p}
          x2={w - p}
          y1={h - p - t * (h - 2 * p)}
          y2={h - p - t * (h - 2 * p)}
          stroke="#E5E7EB"
        />
      ))}
      <polygon
        points={`${p},${h - p} ${pts} ${w - p},${h - p}`}
        style={{ fill: "var(--tint)" }}
      />
      <polyline
        points={pts}
        fill="none"
        style={{ stroke: P }}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {values.map((v, i) => (
        <g
          key={i}
          tabIndex={0}
          role="img"
          aria-label={`${labels[i]}: ${v} ${unit}`}
          onMouseEnter={() => setHi(i)}
          onMouseLeave={() => setHi(null)}
          onFocus={() => setHi(i)}
          onBlur={() => setHi(null)}
        >
          <circle
            cx={x(i)}
            cy={y(v)}
            r={hi === i ? 6 : 3.5}
            style={{ fill: P }}
          />
          <circle cx={x(i)} cy={y(v)} r="14" fill="transparent" />
        </g>
      ))}
      {labels.map((l, i) => (
        <text
          key={l + i}
          x={x(i)}
          y={h - 6}
          textAnchor="middle"
          fontSize="11"
          fill="#6B7280"
        >
          {l}
        </text>
      ))}
      {hi !== null && (
        <Tip
          x={x(hi)}
          y={y(values[hi])}
          text={`${labels[hi]}: ${values[hi]} ${unit}`.trim()}
        />
      )}
    </svg>
  );
}
export function BarChart({
  labels,
  values,
  color = P,
  h = 180,
  onBar,
  unit = "",
  maxAxisLabels,
  emptyText,
  subLabels,
  tips,
  formatValue,
  hideZeros,
}) {
  const [hi, setHi] = useState(null);
  const w = 420,
    p = 24,
    max = (Math.max(0, ...values) || 1) * 1.2,
    bw = (w - 2 * p) / Math.max(values.length, 1);
  const empty =
    values.length === 0 || values.every((value) => Number(value) === 0);
  const labelStep = maxAxisLabels
    ? Math.max(1, Math.ceil(labels.length / maxAxisLabels))
    : 1;
  // Conta a partir do último período: o mais recente sempre aparece, sem encostar no vizinho.
  const showLabel = (i) => (labels.length - 1 - i) % labelStep === 0;
  const show = (v) => (formatValue ? formatValue(v) : v);
  const tipText = (i) =>
    tips?.[i] ?? `${labels[i]}: ${values[i]} ${unit}`.trim();
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width="100%"
      role="img"
      aria-label={empty && emptyText ? emptyText : "Gráfico de barras"}
    >
      <line x1={p} x2={w - p} y1={h - p} y2={h - p} stroke="#E5E7EB" />
      {empty && emptyText ? (
        <text
          x={w / 2}
          y={h / 2}
          textAnchor="middle"
          fontSize="12"
          fill="#6B7280"
        >
          {emptyText}
        </text>
      ) : (
        values.map((v, i) => {
          const bh = (v / max) * (h - 2 * p),
            cx = p + i * bw + bw / 2;
          return (
            <g
              key={i}
              tabIndex={0}
              role={onBar ? "button" : "img"}
              aria-label={`${tipText(i)}${onBar ? ". Abrir registros" : ""}`}
              style={{ cursor: onBar ? "pointer" : "default", outline: "none" }}
              onMouseEnter={() => setHi(i)}
              onMouseLeave={() => setHi(null)}
              onFocus={() => setHi(i)}
              onBlur={() => setHi(null)}
              onClick={() => onBar && onBar(i)}
              onKeyDown={(e) => {
                if (onBar && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  onBar(i);
                }
              }}
            >
              <rect
                x={cx - bw / 2}
                y="0"
                width={bw}
                height={h - p}
                fill="transparent"
              />
              <rect
                x={cx - bw * 0.3}
                y={h - p - bh}
                width={bw * 0.6}
                height={bh}
                rx="4"
                style={{ fill: color }}
                opacity={hi === null || hi === i ? 1 : 0.55}
              />
              {showLabel(i) && !(hideZeros && Number(v) === 0) && (
                <text
                  x={cx}
                  y={h - p - bh - 4}
                  textAnchor="middle"
                  fontSize="11"
                  style={{ fill: "var(--text)" }}
                >
                  {show(v)}
                </text>
              )}
              {showLabel(i) && (
                <text
                  x={cx}
                  y={subLabels ? h - 11 : h - 6}
                  textAnchor="middle"
                  fontSize="11"
                  fill="#6B7280"
                >
                  {labels[i]}
                </text>
              )}
              {subLabels?.[i] && (
                <text
                  x={cx}
                  y={h - 1}
                  textAnchor="middle"
                  fontSize="9"
                  fill="#6B7280"
                >
                  {subLabels[i]}
                </text>
              )}
            </g>
          );
        })
      )}
      {hi !== null && values[hi] !== undefined && (
        <Tip
          x={p + hi * bw + bw / 2}
          y={h - p - (values[hi] / max) * (h - 2 * p) - 6}
          text={tipText(hi)}
        />
      )}
    </svg>
  );
}
export function HBarChart({ rows, onRow, color = P }) {
  // rows: [rótulo, valor, chave]
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <div className="stack" style={{ gap: 6 }}>
      {rows.map((r) => (
        <div
          key={r[0]}
          className="hrow"
          role={onRow ? "button" : undefined}
          tabIndex={onRow ? 0 : undefined}
          aria-label={`${r[0]}: ${r[1]}`}
          onClick={() => onRow && onRow(r)}
          onKeyDown={(e) => {
            if (onRow && e.key === "Enter") onRow(r);
          }}
        >
          <div className="row between meta">
            <span>{r[0]}</span>
            <span>{r[1]}</span>
          </div>
          <div
            style={{ height: 8, background: "var(--panel)", borderRadius: 4 }}
          >
            <div
              style={{
                width: `${(r[1] / max) * 100}%`,
                height: 8,
                background: color,
                borderRadius: 4,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}