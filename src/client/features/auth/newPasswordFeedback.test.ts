import { describe, expect, it } from 'vitest'
import { newPasswordFeedback } from './newPasswordFeedback'

const untouched = { password: false, confirm: false }

describe('newPasswordFeedback', () => {
  it('while typing the first password shows only a counter, no error', () => {
    const f = newPasswordFeedback('abc', '', untouched)
    expect(f.passwordError).toBeUndefined()
    expect(f.passwordHint).toBe('Co najmniej 12 znaków · 3/12')
  })

  it('after leaving the field a too short password is an error that disappears once long enough', () => {
    expect(newPasswordFeedback('abc', '', { password: true, confirm: false }).passwordError).toBe(
      'Hasło musi mieć co najmniej 12 znaków (masz 3).',
    )
    const ok = newPasswordFeedback('abcdefghijkl', '', { password: true, confirm: false })
    expect(ok.passwordError).toBeUndefined()
    expect(ok.passwordHint).toBe('Długość hasła w porządku.')
  })

  it('starting the confirmation also reveals a too short password', () => {
    expect(newPasswordFeedback('abc', 'a', untouched).passwordError).toMatch(/co najmniej 12/)
  })

  it('mismatch shows once the confirmation is as long as the password, or after blur', () => {
    const pw = 'abcdefghijkl'
    expect(newPasswordFeedback(pw, 'abcd', untouched).confirmError).toBeUndefined()
    expect(newPasswordFeedback(pw, 'abcdefghijkX', untouched).confirmError).toBe('Hasła nie są takie same.')
    expect(newPasswordFeedback(pw, 'abcd', { password: true, confirm: true }).confirmError).toBe('Hasła nie są takie same.')
  })

  it('matching passwords give a positive hint; empty touched confirmation asks to repeat', () => {
    const pw = 'abcdefghijkl'
    expect(newPasswordFeedback(pw, pw, untouched)).toMatchObject({ confirmError: undefined, confirmHint: 'Hasła są takie same.' })
    expect(newPasswordFeedback(pw, '', { password: true, confirm: true }).confirmError).toBe('Powtórz hasło.')
  })
})
