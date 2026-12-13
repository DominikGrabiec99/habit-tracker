import { evenPositions, linePath, scaleLinear } from '@/shared/stats'

interface LinePoint {
  label: string
  /** 0–`max`; `null` = brak danych (linia się przerywa). */
  value: number | null
  valueText: string
}

export interface LineChartProps {
  points: readonly LinePoint[]
  ariaLabel: string
  caption: string
  labelHeader: string
  valueHeader: string
  /** Indeksy punktów z podpisem osi X (np. co 5. dzień). */
  ticks: readonly { index: number; label: string }[]
  max?: number
  /** Podpis wartości na osi Y (domyślnie „50%”). */
  formatAxis?: (value: number) => string
  /** Pozioma linia odniesienia (np. cel) z podpisem w legendzie pod wykresem. */
  reference?: { value: number; label: string }
}

const WIDTH = 320
const HEIGHT = 160
const LEFT = 30
const RIGHT = 8
const TOP = 10
const BOTTOM = 24

/** Lekki wykres liniowy w SVG (oś Y 0–100 %, siatka co 50) z tabelą danych dla czytników ekranu. */
export function LineChart({ points, ariaLabel, caption, labelHeader, valueHeader, ticks, max = 100, formatAxis = (v) => `${v}%`, reference }: LineChartProps) {
  const y = scaleLinear([0, max], [HEIGHT - BOTTOM, TOP])
  const xs = evenPositions(points.length, LEFT + 6, WIDTH - RIGHT - 6)
  const plot = points.map((p, i) => ({ x: xs[i] ?? 0, y: p.value === null ? null : y(p.value) }))
  const showDots = points.length <= 31
  return (
    <figure className="flex flex-col gap-2">
      <svg role="img" aria-label={ariaLabel} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-auto w-full">
        {[0, max / 2, max].map((g) => (
          <g key={g}>
            <line x1={LEFT} x2={WIDTH - RIGHT} y1={y(g)} y2={y(g)} className={g === 0 ? 'stroke-border' : 'stroke-line'} strokeWidth="1" />
            <text x={LEFT - 4} y={y(g) + 4} textAnchor="end" fontSize="11" className="fill-muted-foreground">
              {formatAxis(g)}
            </text>
          </g>
        ))}
        {reference ? (
          <line
            x1={LEFT}
            x2={WIDTH - RIGHT}
            y1={y(Math.min(reference.value, max))}
            y2={y(Math.min(reference.value, max))}
            className="stroke-foreground/60"
            strokeWidth="1.5"
            strokeDasharray="5 4"
            data-testid="chart-reference"
          />
        ) : null}
        <path d={linePath(plot)} fill="none" className="stroke-primary" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {showDots
          ? plot.map((p, i) =>
              p.y === null ? null : <circle key={points[i]?.label ?? i} cx={p.x} cy={p.y} r={points.length > 14 ? 2.5 : 3.5} className="fill-primary" />,
            )
          : null}
        {ticks.map((t) => (
          <text key={t.index} x={xs[t.index] ?? 0} y={HEIGHT - 6} textAnchor="middle" fontSize="11" className="fill-muted-foreground">
            {t.label}
          </text>
        ))}
      </svg>
      {reference ? <figcaption className="text-xs text-muted-foreground">Linia przerywana: {reference.label}</figcaption> : null}
      <table className="sr-only">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{labelHeader}</th>
            <th scope="col">{valueHeader}</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.label}>
              <th scope="row">{p.label}</th>
              <td>{p.value === null ? 'brak danych' : p.valueText}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
