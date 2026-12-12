import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { Button } from '@/client/components/atoms/Button'
import { Icon } from '@/client/components/atoms/Icon'
import { ToggleGroup, ToggleGroupItem } from '@/client/components/atoms/ToggleGroup'
import { ScreenHeader } from '@/client/components/organisms/ScreenHeader'
import { formatRange, navLabels } from './format'
import type { CalendarView } from './layout'

export interface CalendarHeaderProps {
  view: CalendarView
  date: string
  onShift: (delta: -1 | 1) => void
  onToday: () => void
  onViewChange: (view: CalendarView) => void
  onAdd: () => void
}

/** Zakres („7–13 grudnia” nad „Grudzień 2026”), ← Dziś →, przełącznik widoku i dodawanie. */
export function CalendarHeader({ view, date, onShift, onToday, onViewChange, onAdd }: CalendarHeaderProps) {
  const { title, subtitle } = formatRange(view, date)
  const labels = navLabels(view)
  return (
    <>
      <ScreenHeader
        title={title}
        subtitle={subtitle ?? undefined}
        action={
          <Button variant="dark" size="icon" aria-label="Dodaj zadanie" onClick={onAdd}>
            <Icon icon={Plus} size={20} />
          </Button>
        }
      />
      <div className="flex flex-col gap-3 pb-3">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" aria-label={labels.prev} onClick={() => onShift(-1)}>
            <Icon icon={ChevronLeft} size={20} />
          </Button>
          <Button variant="outline" onClick={onToday}>
            Dziś
          </Button>
          <Button variant="outline" size="icon" aria-label={labels.next} onClick={() => onShift(1)}>
            <Icon icon={ChevronRight} size={20} />
          </Button>
        </div>
        <ToggleGroup type="single" value={view} aria-label="Widok kalendarza" onValueChange={(v) => v && onViewChange(v as CalendarView)}>
          <ToggleGroupItem value="day">Dzień</ToggleGroupItem>
          <ToggleGroupItem value="week">Tydzień</ToggleGroupItem>
          <ToggleGroupItem value="month">Miesiąc</ToggleGroupItem>
        </ToggleGroup>
      </div>
    </>
  )
}
