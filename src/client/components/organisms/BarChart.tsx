import { useId } from 'react'
import { cn } from '@/client/lib/utils'
import { scaleLinear } from '@/shared/stats'

export interface BarDatum {
  label: string
  /** 0–`max`; `null` = brak danych. */
  value: number | null
  valueText: string
  /** Słupek wyróżniony kolorem ostrzegawczym (i kreskowaniem — kolor nie jest jedynym nośnikiem). */
  low?: boolean
}

export interface BarChartProps {
  data: readonly BarDatum[]
  /** Opis całości do czytnika ekranu (z danymi). */
  ariaLabel: string
  /** Nagłówek kolumn tabeli dla czytnika. */
  caption: string
  valueHeader: string
  labelHeader: string
  max?: number
  average?: number | null
  averageText?: string
}

const WIDTH = 320
const HEIGHT = 168
const TOP = 18
const BOTTOM = 24

/** Lekki wykres słupkowy w SVG (oś od zera) z tabelą danych dla czytników ekranu. */
export function BarChart({ data, ariaLabel, caption, valueHeader, labelHeader, max = 100, average, averageText }: BarChartProps) {
  const patternId = useId()
  const y = scaleLinear([0, max], [HEIGHT - BOTTOM, TOP])
  const slot = WIDTH / Math.max(data.length, 1)
  const barWidth = Math.min(28, slot * 0.6)
  return (
    <figure className="flex flex-col gap-2">
      <svg role="img" aria-label={ariaLabel} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-auto w-full">
        <defs>
          <pattern id={patternId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" className="fill-warning" />
            <rect width="2" height="6" fill="#ffffff" fillOpacity="0.35" />
          </pattern>
        </defs>
        <line x1="0" x2={WIDTH} y1={y(0)} y2={y(0)} className="stroke-border" strokeWidth="1" />
        {average !== null && average !== undefined ? (
          <line x1="0" x2={WIDTH} y1={y(average)} y2={y(average)} className="stroke-muted-foreground" strokeWidth="1" strokeDasharray="4 3" />
        ) : null}
        {data.map((d, i) => {
          const cx = slot * i + slot / 2
          const top = d.value === null ? y(0) : y(Math.max(0, Math.min(max, d.value)))
          return (
            <g key={d.label}>
              {d.value !== null ? (
                <rect
                  x={cx - barWidth / 2}
                  y={top}
                  width={barWidth}
                  height={Math.max(y(0) - top, d.value > 0 ? 1 : 0)}
                  rx="3"
                  fill={d.low ? `url(#${patternId})` : undefined}
                  className={cn(!d.low && 'fill-primary')}
                  data-low={d.low ? 'true' : undefined}
                />
              ) : null}
              <text x={cx} y={d.value === null ? y(0) - 4 : top - 4} textAnchor="middle" fontSize="11" className="fill-foreground font-semibold">
                {d.value === null ? '–' : d.valueText}
              </text>
              <text x={cx} y={HEIGHT - 6} textAnchor="middle" fontSize="12" className="fill-muted-foreground">
                {d.label}
              </text>
            </g>
          )
        })}
      </svg>
      <table className="sr-only">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{labelHeader}</th>
            <th scope="col">{valueHeader}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <th scope="row">{d.label}</th>
              <td>{d.value === null ? 'brak danych' : d.valueText}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {average !== null && average !== undefined && averageText ? <figcaption className="text-sm text-muted-foreground">Linia przerywana: {averageText}.</figcaption> : null}
    </figure>
  )
}
