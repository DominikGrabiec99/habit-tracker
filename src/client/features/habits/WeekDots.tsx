import { cn } from '@/client/lib/utils'
import { describeWeekDots, type WeekDot, type WeekDotKind } from './weekDotsModel'

const DOT_CLASS: Record<WeekDotKind, string> = {
  done: 'size-3.5 bg-primary',
  missed: 'size-3.5 border-[1.5px] border-dot-outline',
  freeze: 'size-3.5 bg-freeze',
  future: 'size-3.5 border-[1.5px] border-dashed border-dot-outline',
  off: 'size-1 bg-border',
}

export function WeekDots({ dots, className }: { dots: WeekDot[]; className?: string }) {
  return (
    <span role="img" aria-label={describeWeekDots(dots)} className={cn('flex items-center gap-1', className)}>
      {dots.map((dot) => (
        <span key={dot.date} aria-hidden="true" className="flex size-3.5 items-center justify-center">
          <span className={cn('rounded-full', DOT_CLASS[dot.kind])} />
        </span>
      ))}
    </span>
  )
}
