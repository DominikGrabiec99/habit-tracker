import type { ReactNode } from 'react'

export function ScreenHeader({ title, subtitle, eyebrow, action }: { title: string; subtitle?: string; eyebrow?: string; action?: ReactNode }) {
  return (
    <header className="flex items-start justify-between gap-3 pb-4 pt-6">
      <div>
        {eyebrow ? <p className="text-sm font-medium text-muted-foreground">{eyebrow}</p> : null}
        <h1 className="font-display text-[28px] font-bold leading-tight">{title}</h1>
        {subtitle ? <p className="mt-0.5 text-[15px] text-muted-foreground">{subtitle}</p> : null}
      </div>
      {action}
    </header>
  )
}
