import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticatorTransportFuture,
  type WebAuthnCredential,
} from '@simplewebauthn/server'
import type { Context } from 'hono'
import type { AppEnv } from '../env'
import { publicOrigin } from './origin'
import { base64UrlToBytes, bytesToBase64Url, randomBytes } from './crypto'
import type { AuthenticationResponse, RegistrationResponse } from '@/shared/schemas/webauthn'

export const RP_NAME = 'Habit Tracker'
export const CHALLENGE_TTL_MS = 5 * 60 * 1000

export interface RpInfo {
  rpID: string
  origin: string
}

/** origin = `PUBLIC_ORIGIN` (lokalnie fallback na URL żądania), rpID = jego hostname. */
export function getRpInfo(c: Context<AppEnv>): RpInfo {
  const origin = publicOrigin(c)
  return { rpID: new URL(origin).hostname, origin }
}

export function newUserHandle(): string {
  return bytesToBase64Url(randomBytes(16))
}

export interface StoredPasskeyRef {
  credentialId: string
  transports: string | null
}

function parseTransports(raw: string | null): AuthenticatorTransportFuture[] | undefined {
  if (!raw) return undefined
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed.filter((t) => typeof t === 'string') as AuthenticatorTransportFuture[]) : undefined
  } catch {
    return undefined
  }
}

export function registrationOptions(rp: RpInfo, userHandle: string, existing: StoredPasskeyRef[]) {
  return generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: rp.rpID,
    userName: 'owner',
    userDisplayName: 'Właściciel',
    userID: base64UrlToBytes(userHandle),
    attestationType: 'none',
    supportedAlgorithmIDs: [-7, -257],
    timeout: 60000,
    excludeCredentials: existing.map((p) => ({ id: p.credentialId, transports: parseTransports(p.transports) })),
    authenticatorSelection: { residentKey: 'preferred', userVerification: 'preferred' },
  })
}

export function authenticationOptions(rp: RpInfo, existing: StoredPasskeyRef[]) {
  return generateAuthenticationOptions({
    rpID: rp.rpID,
    timeout: 60000,
    userVerification: 'preferred',
    allowCredentials: existing.map((p) => ({ id: p.credentialId, transports: parseTransports(p.transports) })),
  })
}

export async function verifyRegistration(response: RegistrationResponse, expectedChallenge: string, rp: RpInfo) {
  try {
    return await verifyRegistrationResponse({
      response: response as unknown as Parameters<typeof verifyRegistrationResponse>[0]['response'],
      expectedChallenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.rpID,
      requireUserVerification: false,
    })
  } catch {
    return null
  }
}

export interface StoredCredential {
  credentialId: string
  publicKey: string
  counter: number
  transports: string | null
}

export function toWebAuthnCredential(p: StoredCredential): WebAuthnCredential {
  return { id: p.credentialId, publicKey: base64UrlToBytes(p.publicKey), counter: p.counter, transports: parseTransports(p.transports) }
}

export async function verifyAuthentication(
  response: AuthenticationResponse,
  expectedChallenge: string,
  rp: RpInfo,
  credential: StoredCredential,
) {
  try {
    return await verifyAuthenticationResponse({
      response: response as unknown as Parameters<typeof verifyAuthenticationResponse>[0]['response'],
      expectedChallenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.rpID,
      credential: toWebAuthnCredential(credential),
      requireUserVerification: false,
    })
  } catch {
    return null
  }
}
