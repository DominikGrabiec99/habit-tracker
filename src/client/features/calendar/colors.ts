import type { HabitColorKey } from '@/shared/habits'
import type { TagDto } from '@/shared/schemas/tasks'

export interface BlockTone {
  /** Jasne tło bloku i ciemny tekst (kontrast >= 4.5:1, sprawdzany w testach). */
  background: string
  color: string
  /** Pasek akcentu z lewej strony. */
  accent: string
}

const TONES: Record<HabitColorKey, BlockTone> = {
  green: { background: '#E6EFE9', color: '#1F4A36', accent: '#2F6B4F' },
  blue: { background: '#E1EDF7', color: '#174468', accent: '#2C6A9A' },
  teal: { background: '#DCF0F5', color: '#0A4A5F', accent: '#0E7090' },
  purple: { background: '#EDE8FB', color: '#43267A', accent: '#6941C6' },
  pink: { background: '#FBE5EF', color: '#85104F', accent: '#C11574' },
  red: { background: '#FBE5E2', color: '#86190F', accent: '#B42318' },
  orange: { background: '#FDEBD9', color: '#7A3004', accent: '#B54708' },
  graphite: { background: '#E8EBEF', color: '#2F3A4B', accent: '#475467' },
}

export const DEFAULT_TONE: BlockTone = TONES.green
/** Zrobione: wyszarzone. */
export const DONE_TONE: BlockTone = { background: '#EEECE6', color: '#5C5F63', accent: '#A3A6AA' }

export const ALL_TONES: readonly BlockTone[] = [...Object.values(TONES), DONE_TONE]

/** Kolor bloku z pierwszego tagu zadania (kolejność z `tagIds`); bez tagu — jasna zieleń. */
export function toneFor(tagIds: readonly number[], tags: readonly TagDto[], done: boolean): BlockTone {
  if (done) return DONE_TONE
  const first = tagIds[0]
  const tag = first === undefined ? undefined : tags.find((t) => t.id === first)
  return (tag && (TONES as Record<string, BlockTone | undefined>)[tag.color]) || DEFAULT_TONE
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * (channels[0] ?? 0) + 0.7152 * (channels[1] ?? 0) + 0.0722 * (channels[2] ?? 0)
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05)
}
