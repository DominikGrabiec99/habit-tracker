import type { ComponentProps } from 'react'
import { cn } from '@/client/lib/utils'

export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return <div aria-hidden="true" className={cn('animate-pulse rounded-ctl bg-muted', className)} {...props} />
}
