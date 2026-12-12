import { describe, expect, it } from 'vitest'
import { CHART_COLORS } from './chartColors'

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

describe('chart colours', () => {
  it('bars and lines have >= 3:1 contrast against the card background', () => {
    expect(contrast(CHART_COLORS.ok, CHART_COLORS.background)).toBeGreaterThanOrEqual(3)
    expect(contrast(CHART_COLORS.low, CHART_COLORS.background)).toBeGreaterThanOrEqual(3)
  })
  it('the mockup orange fails 3:1, which is why the warning token is used', () => {
    expect(contrast(CHART_COLORS.mockupLow, CHART_COLORS.background)).toBeLessThan(3)
  })
})
