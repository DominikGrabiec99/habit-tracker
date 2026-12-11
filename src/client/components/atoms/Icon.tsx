import type { LucideIcon, LucideProps } from 'lucide-react'

export interface IconProps extends Omit<LucideProps, 'ref'> {
  icon: LucideIcon
  /** Gdy podane, ikona niesie znaczenie (role="img" + aria-label); inaczej jest dekoracyjna (aria-hidden). */
  label?: string
}

/** Cienki wrapper na ikony lucide: spójny strokeWidth i aria-hidden dla ikon dekoracyjnych. */
export function Icon({ icon: Glyph, label, size = 24, strokeWidth = 2, ...rest }: IconProps) {
  return label ? (
    <Glyph role="img" aria-label={label} size={size} strokeWidth={strokeWidth} {...rest} />
  ) : (
    <Glyph aria-hidden="true" focusable="false" size={size} strokeWidth={strokeWidth} {...rest} />
  )
}
