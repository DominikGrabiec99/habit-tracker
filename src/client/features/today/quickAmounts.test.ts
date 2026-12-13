import { describe, expect, it } from 'vitest'
import { quickAmounts } from './quickAmounts'

describe('quickAmounts', () => {
  it('adds 1×, 2× and 4× step to the current value and offers "Do celu"', () => {
    const chips = quickAmounts(500, 250, 2000, 'ml')
    expect(chips.map((c) => c.label)).toEqual(['+250 ml', '+500 ml', '+1000 ml', 'Do celu'])
    expect(chips.map((c) => c.value)).toEqual([750, 1000, 1500, 2000])
  })

  it('handles decimal steps without float drift', () => {
    expect(quickAmounts(0.2, 0.1, 1, 'l').map((c) => c.value)).toEqual([0.3, 0.4, 0.6, 1])
  })
  it('hides "Do celu" once the target is reached or exceeded', () => {
    expect(quickAmounts(2000, 250, 2000, 'ml').map((c) => c.key)).toEqual(['x1', 'x2', 'x4'])
    expect(quickAmounts(2500, 250, 2000, 'ml').map((c) => c.key)).toEqual(['x1', 'x2', 'x4'])
  })
})
