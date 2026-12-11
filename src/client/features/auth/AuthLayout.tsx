import type { ReactNode } from 'react'

export function AuthLayout({
  title,
  subtitle,
  top,
  children,
}: {
  title: string
  subtitle: string
  top?: ReactNode
  children: ReactNode
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-5 py-10">
      {top}
      <header>
        <p className="font-display text-sm font-semibold uppercase tracking-wide text-primary">Habit Tracker</p>
        <h1 className="mt-2 font-display text-[30px] font-bold leading-tight">{title}</h1>
        <p className="mt-2 text-[15px] text-muted-foreground">{subtitle}</p>
      </header>
      {children}
    </main>
  )
}
