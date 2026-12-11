import type { ReactNode } from 'react'
import { Card } from '@/client/components/molecules/Card'

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string
  description: string
  action?: ReactNode
  icon?: ReactNode
}) {
  return (
    <Card className="items-center gap-3 px-6 py-10 text-center">
      {icon ? (
        <div aria-hidden="true" className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary">
          {icon}
        </div>
      ) : null}
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      <p className="max-w-xs text-[15px] text-muted-foreground">{description}</p>
      {action}
    </Card>
  )
}
