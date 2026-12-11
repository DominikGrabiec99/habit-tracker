import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser'
import {
  authenticationResponseSchema,
  registrationResponseSchema,
  type AuthenticationResponse,
  type RegistrationResponse,
} from '@/shared/schemas/webauthn'

export function isPasskeySupported(): boolean {
  return typeof window !== 'undefined' && browserSupportsWebAuthn()
}

export type PasskeyResult<T> = { cancelled: false; response: T } | { cancelled: true }

function isCancel(error: unknown): boolean {
  return error instanceof Error && (error.name === 'NotAllowedError' || error.name === 'AbortError')
}

export async function runRegistration(options: Record<string, unknown>): Promise<PasskeyResult<RegistrationResponse>> {
  try {
    const response = await startRegistration({ optionsJSON: options as unknown as PublicKeyCredentialCreationOptionsJSON })
    return { cancelled: false, response: registrationResponseSchema.parse(response) }
  } catch (error) {
    if (isCancel(error)) return { cancelled: true }
    throw error
  }
}

export async function runAuthentication(options: Record<string, unknown>): Promise<PasskeyResult<AuthenticationResponse>> {
  try {
    const response = await startAuthentication({ optionsJSON: options as unknown as PublicKeyCredentialRequestOptionsJSON })
    return { cancelled: false, response: authenticationResponseSchema.parse(response) }
  } catch (error) {
    if (isCancel(error)) return { cancelled: true }
    throw error
  }
}
