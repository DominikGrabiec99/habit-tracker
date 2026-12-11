import { z } from 'zod'
import { deviceNameSchema } from './common'

const b64 = (max: number) => z.string().min(1).max(max)

const clientExtensionResults = z.record(z.string(), z.unknown()).default({})
const transports = z.array(z.string().max(30)).max(10).optional()

/** Luźne schematy odpowiedzi WebAuthn — pełną weryfikację robi @simplewebauthn/server. */
export const registrationResponseSchema = z.object({
  id: b64(1024),
  rawId: b64(1024),
  type: z.literal('public-key'),
  authenticatorAttachment: z.string().max(30).optional(),
  clientExtensionResults,
  response: z.object({
    clientDataJSON: b64(4096),
    attestationObject: b64(16384),
    authenticatorData: b64(4096).optional(),
    transports,
    publicKeyAlgorithm: z.number().optional(),
    publicKey: b64(2048).optional(),
  }),
})
export type RegistrationResponse = z.infer<typeof registrationResponseSchema>

export const authenticationResponseSchema = z.object({
  id: b64(1024),
  rawId: b64(1024),
  type: z.literal('public-key'),
  authenticatorAttachment: z.string().max(30).optional(),
  clientExtensionResults,
  response: z.object({
    clientDataJSON: b64(4096),
    authenticatorData: b64(4096),
    signature: b64(2048),
    userHandle: z.string().max(1024).optional(),
  }),
})
export type AuthenticationResponse = z.infer<typeof authenticationResponseSchema>

export const registerPasskeyVerifySchema = z.object({
  challengeId: z.string().min(1).max(64),
  response: registrationResponseSchema,
  deviceName: deviceNameSchema,
})
export type RegisterPasskeyVerify = z.infer<typeof registerPasskeyVerifySchema>

export const loginPasskeyRequestSchema = z.object({
  method: z.literal('passkey'),
  challengeId: z.string().min(1).max(64),
  response: authenticationResponseSchema,
  deviceName: deviceNameSchema,
})

/** Odpowiedź /options — `options` przekazywane wprost do @simplewebauthn/browser. */
export const passkeyOptionsResponseSchema = z.object({
  challengeId: z.string(),
  options: z.record(z.string(), z.unknown()),
})
export type PasskeyOptionsResponse = z.infer<typeof passkeyOptionsResponseSchema>
