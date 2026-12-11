import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// Nasze promienie z tokens.css (rounded-ctl / -card / -sheet) muszą być znane tailwind-merge,
// inaczej nie zostaną nadpisane przez inne klasy `rounded-*`.
const twMerge = extendTailwindMerge({
  extend: { theme: { radius: ['ctl', 'card', 'sheet'] } },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
