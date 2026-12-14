import { X } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import type { ComponentProps } from 'react'
import { Icon } from '@/client/components/atoms/Icon'
import { cn } from '@/client/lib/utils'

/** Klasy tła pod oknem — wspólne dla Dialog, Sheet i AlertDialog. */
export const overlayClassName =
  'fixed inset-0 z-50 touch-none overscroll-contain bg-black/50 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0'

/** Tło (overlay) okna modalnego opartego na Radix Dialog (Dialog i Sheet). */
export function ModalOverlay({ className, ...props }: ComponentProps<typeof DialogPrimitive.Overlay>) {
  return <DialogPrimitive.Overlay className={cn(overlayClassName, className)} {...props} />
}

/** Przycisk „Zamknij” w prawym górnym rogu okna (cel dotyku 44 px). */
export function ModalClose({ className, ...props }: ComponentProps<typeof DialogPrimitive.Close>) {
  return (
    <DialogPrimitive.Close
      aria-label="Zamknij"
      className={cn(
        'absolute top-2 right-2 inline-flex size-11 items-center justify-center rounded-ctl text-muted-foreground outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50',
        className,
      )}
      {...props}
    >
      <Icon icon={X} size={20} />
    </DialogPrimitive.Close>
  )
}
