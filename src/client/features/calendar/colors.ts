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
  amber: { background: '#FBF0D5', color: '#6B4400', accent: '#A96B00' },
  lime: { background: '#ECF5DC', color: '#33530A', accent: '#4D7C0F' },
  emerald: { background: '#DDF3EA', color: '#04503A', accent: '#047857' },
  cyan: { background: '#DDF3F9', color: '#055268', accent: '#0784A5' },
  indigo: { background: '#E6E6FB', color: '#2B2483', accent: '#4338CA' },
  violet: { background: '#F6E4F8', color: '#6B1472', accent: '#86198F' },
  rose: { background: '#FDE4E9', color: '#8E1030', accent: '#E11D48' },
  brown: { background: '#F3E9E1', color: '#5A3B25', accent: '#8B5E3C' },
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
