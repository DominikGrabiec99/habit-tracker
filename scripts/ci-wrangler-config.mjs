// CI (GitHub Actions): wpisuje do wrangler.toml wartości produkcyjne z zmiennych środowiska,
// żeby w repo zostały placeholdery. Żadna z tych wartości nie jest sekretem.
// Użycie: D1_DATABASE_ID=… PUBLIC_ORIGIN=https://… VAPID_PUBLIC_KEY=… node scripts/ci-wrangler-config.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const file = 'wrangler.toml'
let toml = readFileSync(file, 'utf8')

/** Podmienia wartość `key = "…"` (dokładnie jedno wystąpienie). */
function setValue(key, value) {
  const pattern = new RegExp(`^(${key}\\s*=\\s*)"[^"\\n]*"`, 'm')
  if (!pattern.test(toml)) throw new Error(`Nie znaleziono klucza ${key} w ${file}`)
  if (/["\\\n]/.test(value)) throw new Error(`Niedozwolone znaki w wartości ${key}`)
  toml = toml.replace(pattern, `$1"${value}"`)
}

const databaseId = process.env.D1_DATABASE_ID?.trim()
const publicOrigin = process.env.PUBLIC_ORIGIN?.trim().replace(/\/+$/, '')
const vapidPublicKey = process.env.VAPID_PUBLIC_KEY?.trim() ?? ''

if (!databaseId || !/^[0-9a-f-]{36}$/i.test(databaseId)) throw new Error('D1_DATABASE_ID: brak albo zły format (UUID).')
if (!publicOrigin?.startsWith('https://')) throw new Error('PUBLIC_ORIGIN: brak albo nie zaczyna się od https://')

setValue('database_id', databaseId)
setValue('PUBLIC_ORIGIN', publicOrigin)
setValue('VAPID_PUBLIC_KEY', vapidPublicKey)

writeFileSync(file, toml)
console.log(`wrangler.toml: database_id, PUBLIC_ORIGIN=${publicOrigin}, VAPID_PUBLIC_KEY ${vapidPublicKey ? 'ustawiony' : 'pusty (push wyłączony)'}`)
