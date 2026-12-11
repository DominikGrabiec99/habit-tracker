import type { ReactNode } from 'react'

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
    <div className="flex flex-col items-center gap-3 rounded-card border border-line bg-surface px-6 py-10 text-center">
      {icon ? (
        <div aria-hidden="true" className="flex size-12 items-center justify-center rounded-full bg-accent-light text-accent">
          {icon}
        </div>
      ) : null}
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      <p className="max-w-xs text-[15px] text-text-muted">{description}</p>
      {action}
    </div>
  )
}
