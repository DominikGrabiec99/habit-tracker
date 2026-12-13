import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@/shared/schemas/auth'

export interface NewPasswordTouched {
  password: boolean
  confirm: boolean
}

export interface NewPasswordFeedback {
  passwordError?: string
  confirmError?: string
  /** Podpowiedź pod nowym hasłem (licznik znaków albo potwierdzenie długości), gdy nie ma błędu. */
  passwordHint: string
  /** Podpowiedź pod powtórzeniem, gdy hasła się zgadzają. */
  confirmHint?: string
}

/**
 * Walidacja „na żywo” pary nowe hasło + powtórzenie (konfiguracja konta, zmiana hasła).
 * Błąd długości pojawia się po opuszczeniu pola (albo gdy użytkownik zaczął powtarzać hasło) i znika od razu,
 * gdy hasło jest wystarczająco długie. Niezgodność haseł widać od razu, gdy powtórzenie ma już tyle znaków co hasło
 * (albo po opuszczeniu pola) — bez straszenia przy pierwszej literze.
 */
export function newPasswordFeedback(password: string, confirm: string, touched: NewPasswordTouched): NewPasswordFeedback {
  const length = password.length
  const tooShort = length < PASSWORD_MIN_LENGTH
  const showPasswordError = touched.password || confirm.length > 0

  let passwordError: string | undefined
  if (length > PASSWORD_MAX_LENGTH) passwordError = `Hasło może mieć najwyżej ${PASSWORD_MAX_LENGTH} znaków.`
  else if (showPasswordError && length === 0) passwordError = 'Podaj hasło.'
  else if (showPasswordError && tooShort) {
    passwordError = `Hasło musi mieć co najmniej ${PASSWORD_MIN_LENGTH} znaków (masz ${length}).`
  }

  const passwordHint = tooShort
    ? `Co najmniej ${PASSWORD_MIN_LENGTH} znaków${length > 0 ? ` · ${length}/${PASSWORD_MIN_LENGTH}` : ''}`
    : 'Długość hasła w porządku.'

  const mismatch = confirm.length > 0 && confirm !== password
  let confirmError: string | undefined
  if (mismatch && (touched.confirm || confirm.length >= length)) confirmError = 'Hasła nie są takie same.'
  else if (touched.confirm && confirm.length === 0) confirmError = 'Powtórz hasło.'

  const confirmHint = confirm.length > 0 && !mismatch ? 'Hasła są takie same.' : undefined

  return { passwordError, confirmError, passwordHint, confirmHint }
}
