import { describe, expect, it } from 'vitest'
import { resolveAppVersion } from './app-version'

const NOW = 1_800_000_000_000

describe('resolveAppVersion', () => {
  it('prefers APP_VERSION from the environment', () => {
    expect(resolveAppVersion({ APP_VERSION: ' v1 ' }, () => 'abc', NOW)).toBe('v1')
  })
  it('uses the short commit hash for a clean tree', () => {
    const run = (args: string[]) => (args[0] === 'rev-parse' ? 'abc1234567' : '')
    expect(resolveAppVersion({}, run, NOW)).toBe('abc1234567')
  })
  it('marks a dirty tree with a timestamp so it differs from the commit', () => {
    const run = (args: string[]) => (args[0] === 'rev-parse' ? 'abc1234567' : ' M src/x.ts')
    expect(resolveAppVersion({}, run, NOW)).toBe(`abc1234567-dirty-${NOW}`)
  })
  it('falls back to the timestamp when git is unavailable', () => {
    const run = () => {
      throw new Error('git: not found')
    }
    expect(resolveAppVersion({}, run, NOW)).toBe(String(NOW))
  })
})
