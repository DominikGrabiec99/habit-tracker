import { describe, expect, it } from 'vitest'
import tokens from '@/client/styles/tokens.css?raw'
import { contrastRatio as contrast } from '@/client/lib/color'
import { HABIT_COLORS } from '@/shared/habits'

const dark = tokens.slice(tokens.indexOf('.dark {'))
const light = tokens.slice(0, tokens.indexOf('.dark {'))
const read = (css: string, name: string) => new RegExp(`${name}: (#[0-9a-f]{6});`).exec(css)?.[1] ?? ''

describe.each([
  ['light', light],
  ['dark', dark],
])('habit colours (%s theme)', (_theme, css) => {
  const card = read(css, '--color-surface')
  const foreground = read(css, '--habit-foreground')

  it.each(HABIT_COLORS)('%s has >= 3:1 against the card and the icon', (key) => {
    const color = read(css, `--habit-${key}`)
    expect(contrast(color, card)).toBeGreaterThanOrEqual(3)
    expect(contrast(color, foreground)).toBeGreaterThanOrEqual(3)
  })
})
