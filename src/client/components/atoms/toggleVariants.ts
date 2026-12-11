import { cva, type VariantProps } from 'class-variance-authority'

export const toggleVariants = cva(
  'inline-flex min-h-11 min-w-11 flex-1 items-center justify-center gap-2 px-3 text-[15px] font-semibold whitespace-nowrap transition-colors outline-none focus-visible:z-10 focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:data-[state=off]:opacity-60 data-[state=off]:bg-card data-[state=off]:text-foreground data-[state=off]:hover:bg-muted data-[state=on]:bg-primary data-[state=on]:text-primary-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0',
)

export type ToggleVariantProps = VariantProps<typeof toggleVariants>
