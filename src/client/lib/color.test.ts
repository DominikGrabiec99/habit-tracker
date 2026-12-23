import { describe, expect, it } from 'vitest'
import { contrastRatio, readableTextColor } from './color'

describe('readableTextColor', () => {
  it('picks white on dark and black on light backgrounds', () => {
    expect(readableTextColor('#000000')).toBe('#ffffff')
    expect(readableTextColor('#1f4a36')).toBe('#ffffff')
    expect(readableTextColor('#ffffff')).toBe('#000000')
    expect(readableTextColor('#ffee00')).toBe('#000000')
  })

  it('gives >= 4.5:1 for any background', () => {
    const steps = [0, 51, 102, 118, 119, 153, 204, 255].map((v) => v.toString(16).padStart(2, '0'))
    for (const r of steps)
      for (const g of steps)
        for (const b of steps) {
          const background = `#${r}${g}${b}`
          expect(contrastRatio(background, readableTextColor(background)), background).toBeGreaterThanOrEqual(4.5)
        }
  })
})
