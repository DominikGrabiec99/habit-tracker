import { cn } from '@/client/lib/utils'
import type { Heatmap as HeatmapData, HeatCellKind } from './heatmapModel'

const CELL_CLASS: Record<HeatCellKind, string> = {
  full: 'bg-primary',
  partial: 'bg-heat-partial',
  empty: 'bg-heat-empty',
  future: 'border border-dashed border-dot-outline',
}

export function Heatmap({ heatmap }: { heatmap: HeatmapData }) {
  return (
    <div role="img" aria-label={heatmap.summary} className="mx-auto grid w-max grid-flow-col grid-rows-7 gap-[3px]">
      {heatmap.cells.map((cell) => (
        <span key={cell.date} title={cell.label} className={cn('size-3.5 rounded-[3px]', CELL_CLASS[cell.kind])} />
      ))}
    </div>
  )
}
