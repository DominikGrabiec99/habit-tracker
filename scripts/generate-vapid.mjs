// Generuje parę kluczy VAPID (P-256) dla Web Push. Uruchom: node scripts/generate-vapid.mjs
// Klucz publiczny trafia do `[vars]` w wrangler.toml, prywatny — do `wrangler secret put` / `.dev.vars`.
import { webcrypto } from 'node:crypto'

const { subtle } = webcrypto
const pair = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const publicKey = Buffer.from(await subtle.exportKey('raw', pair.publicKey)).toString('base64url')
const { d } = await subtle.exportKey('jwk', pair.privateKey)

console.log('VAPID_PUBLIC_KEY  (wrangler.toml [vars], nie jest tajny):')
console.log(`  ${publicKey}`)
console.log('\nVAPID_PRIVATE_KEY (SEKRET — wrangler secret put VAPID_PRIVATE_KEY / .dev.vars):')
console.log(`  ${d}`)
console.log('\nVAPID_SUBJECT     (SEKRET — np. mailto:ty@example.com):')
console.log('  mailto:twoj@adres.pl')
