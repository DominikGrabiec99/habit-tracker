import {
  Apple,
  BedDouble,
  BookOpen,
  Brain,
  Check,
  CigaretteOff,
  CodeXml,
  Droplet,
  Dumbbell,
  Footprints,
  GlassWater,
  Heart,
  Languages,
  Leaf,
  Moon,
  PenLine,
  Pill,
  Salad,
  Sprout,
  Sun,
  type LucideIcon,
} from 'lucide-react'
import { HABIT_COLORS, HABIT_ICONS, type HabitColorKey, type HabitIconKey } from '@/shared/habits'

export const HABIT_ICON_COMPONENTS: Record<HabitIconKey, { icon: LucideIcon; label: string }> = {
  check: { icon: Check, label: 'Znacznik' },
  dumbbell: { icon: Dumbbell, label: 'Hantle' },
  footprints: { icon: Footprints, label: 'Kroki' },
  droplet: { icon: Droplet, label: 'Kropla' },
  'glass-water': { icon: GlassWater, label: 'Szklanka wody' },
  apple: { icon: Apple, label: 'Jabłko' },
  salad: { icon: Salad, label: 'Sałatka' },
  'book-open': { icon: BookOpen, label: 'Książka' },
  brain: { icon: Brain, label: 'Mózg' },
  moon: { icon: Moon, label: 'Księżyc' },
  'bed-double': { icon: BedDouble, label: 'Łóżko' },
  sun: { icon: Sun, label: 'Słońce' },
  pill: { icon: Pill, label: 'Tabletka' },
  leaf: { icon: Leaf, label: 'Liść' },
  sprout: { icon: Sprout, label: 'Kiełek' },
  'pen-line': { icon: PenLine, label: 'Pióro' },
  languages: { icon: Languages, label: 'Języki' },
  'code-xml': { icon: CodeXml, label: 'Kod' },
  heart: { icon: Heart, label: 'Serce' },
  'cigarette-off': { icon: CigaretteOff, label: 'Bez papierosów' },
}

export const HABIT_COLOR_SWATCHES: Record<HabitColorKey, { label: string; hex: string }> = {
  green: { label: 'Zielony', hex: '#2F6B4F' },
  blue: { label: 'Niebieski', hex: '#2C6A9A' },
  teal: { label: 'Morski', hex: '#0E7090' },
  purple: { label: 'Fioletowy', hex: '#6941C6' },
  pink: { label: 'Różowy', hex: '#C11574' },
  red: { label: 'Czerwony', hex: '#B42318' },
  orange: { label: 'Pomarańczowy', hex: '#B54708' },
  graphite: { label: 'Grafitowy', hex: '#475467' },
}

export function habitIcon(key: string): LucideIcon {
  return (HABIT_ICON_COMPONENTS as Record<string, { icon: LucideIcon } | undefined>)[key]?.icon ?? Check
}

export function habitColorHex(key: string): string {
  return (HABIT_COLOR_SWATCHES as Record<string, { hex: string } | undefined>)[key]?.hex ?? HABIT_COLOR_SWATCHES.green.hex
}

export { HABIT_COLORS, HABIT_ICONS }
