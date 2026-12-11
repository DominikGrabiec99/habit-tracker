import { apiFetch } from '@/client/lib/api'
import { meSchema, setupStatusSchema, type LoginRequest, type SetupRequest } from '@/shared/schemas/auth'
import { passkeyOptionsResponseSchema, type RegisterPasskeyVerify } from '@/shared/schemas/webauthn'
import { z } from 'zod'

const okSchema = z.object({ ok: z.literal(true) })

export const authApi = {
  setupStatus: () => apiFetch('/api/setup/status', { schema: setupStatusSchema }),
  me: () => apiFetch('/api/auth/me', { schema: meSchema }),
  setup: (body: SetupRequest) => apiFetch('/api/setup', { method: 'POST', body, schema: okSchema }),
  login: (body: LoginRequest) => apiFetch('/api/auth/login', { method: 'POST', body, schema: okSchema }),
  loginOptions: () => apiFetch('/api/auth/login/options', { method: 'POST', schema: passkeyOptionsResponseSchema }),
  logout: () => apiFetch('/api/auth/logout', { method: 'POST' }),
  registerOptions: () => apiFetch('/api/auth/passkeys/register/options', { method: 'POST', schema: passkeyOptionsResponseSchema }),
  registerVerify: (body: RegisterPasskeyVerify) =>
    apiFetch('/api/auth/passkeys/register/verify', { method: 'POST', body, schema: okSchema }),
}
