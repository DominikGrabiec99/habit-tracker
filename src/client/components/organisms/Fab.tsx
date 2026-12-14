import { Plus } from 'lucide-react'
import type { ComponentProps } from 'react'
import { Icon } from '@/client/components/atoms/Icon'
import { cn } from '@/client/lib/utils'

export interface FabProps extends Omit<ComponentProps<'button'>, 'children'> {
  /** Etykieta dla czytników ekranu (przycisk ma tylko ikonę). */
  label: string
}

/** Pływający przycisk „Dodaj” (56 px) nad dolną nawigacją, po prawej; bez wiedzy o domenie. */
export function Fab({ label, className, type = 'button', ...props }: FabProps) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+4.75rem)] z-30">
      <div className="mx-auto flex max-w-xl justify-end px-4">
        <button
          type={type}
          aria-label={label}
          className={cn(
            'pointer-events-auto inline-flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg outline-none transition-colors hover:bg-(--primary-hover) focus-visible:ring-[3px] focus-visible:ring-ring/50',
            className,
          )}
          {...props}
        >
          <Icon icon={Plus} size={26} />
        </button>
      </div>
    </div>
  )
}
