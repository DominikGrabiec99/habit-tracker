import { base64UrlToBytes, bytesToBase64Url, randomBytes, timingSafeEqual } from './crypto'

// 50 000 iteracji to kompromis względem limitu 10 ms CPU na darmowym planie
// (OWASP zaleca 600 000). Kompensują: min. 12 znaków, throttling i passkey.
export const PBKDF2_ITERATIONS = 50_000
const SALT_BYTES = 16
const HASH_BYTES = 32
const PREFIX = 'pbkdf2-sha256'

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, HASH_BYTES * 8)
  return new Uint8Array(bits)
}

export async function hashPassword(password: string, iterations = PBKDF2_ITERATIONS): Promise<string> {
  const salt = randomBytes(SALT_BYTES)
  const hash = await derive(password, salt, iterations)
  return `${PREFIX}$${iterations}$${bytesToBase64Url(salt)}$${bytesToBase64Url(hash)}`
}

export interface VerifyResult {
  valid: boolean
  /** true, gdy hasło poprawne, ale zapisano je z inną liczbą iteracji. */
  needsRehash: boolean
}

export async function verifyPassword(password: string, stored: string): Promise<VerifyResult> {
  const parts = stored.split('$')
  const [prefix, iterRaw, saltB64, hashB64] = parts
  const iterations = Number(iterRaw)
  if (
    parts.length !== 4 ||
    prefix !== PREFIX ||
    !Number.isInteger(iterations) ||
    iterations < 1 ||
    iterations > 100_000 ||
    !saltB64 ||
    !hashB64
  ) {
    return { valid: false, needsRehash: false }
  }
  const expected = base64UrlToBytes(hashB64)
  const actual = await derive(password, base64UrlToBytes(saltB64), iterations)
  const valid = timingSafeEqual(actual, expected)
  return { valid, needsRehash: valid && iterations !== PBKDF2_ITERATIONS }
}
