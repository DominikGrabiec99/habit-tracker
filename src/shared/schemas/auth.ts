import { z } from 'zod'
import { deviceNameSchema } from './common'
import { loginPasskeyRequestSchema } from './webauthn'

export const passwordSchema = z.string().min(12, 'Hasło musi mieć co najmniej 12 znaków.').max(128, 'Hasło może mieć najwyżej 128 znaków.')

export const setupRequestSchema = z.object({
  setupCode: z.string().min(1, 'Podaj kod konfiguracji.').max(200, 'Kod konfiguracji jest za długi.'),
  password: passwordSchema,
  deviceName: deviceNameSchema,
})
export type SetupRequest = z.infer<typeof setupRequestSchema>

/** Formularz klienta: to samo co żądanie + potwierdzenie hasła. */
export const setupFormSchema = setupRequestSchema
  .omit({ deviceName: true })
  .extend({ passwordConfirm: z.string().min(1, 'Powtórz hasło.') })
  .refine((v) => v.password === v.passwordConfirm, {
    message: 'Hasła nie są takie same.',
    path: ['passwordConfirm'],
  })
export type SetupFormValues = z.infer<typeof setupFormSchema>

export const loginRequestSchema = z.discriminatedUnion('method', [
  z.object({
    method: z.literal('password'),
    password: z.string().min(1, 'Podaj hasło.').max(128, 'Hasło jest za długie.'),
    deviceName: deviceNameSchema,
  }),
  loginPasskeyRequestSchema,
])
export type LoginRequest = z.infer<typeof loginRequestSchema>

export const loginFormSchema = z.object({
  password: z.string().min(1, 'Podaj hasło.').max(128, 'Hasło jest za długie.'),
})

export const setupStatusSchema = z.object({
  configured: z.boolean(),
  hasPasskey: z.boolean(),
})
export type SetupStatus = z.infer<typeof setupStatusSchema>

export const meSchema = z.object({
  authenticated: z.literal(true),
  session: z.object({
    deviceName: z.string().nullable(),
    createdAt: z.string(),
  }),
  hasPasskey: z.boolean(),
})
export type Me = z.infer<typeof meSchema>

export const changePasswordRequestSchema = z
  .object({
    currentPassword: z.string().min(1, 'Podaj obecne hasło.').max(128, 'Hasło jest za długie.'),
    newPassword: passwordSchema,
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    message: 'Nowe hasło musi różnić się od obecnego.',
    path: ['newPassword'],
  })
export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>

/** Formularz klienta: to samo co żądanie + powtórzenie nowego hasła. */
export const changePasswordFormSchema = z
  .object({
    currentPassword: z.string().min(1, 'Podaj obecne hasło.').max(128, 'Hasło jest za długie.'),
    newPassword: passwordSchema,
    newPasswordConfirm: z.string().min(1, 'Powtórz nowe hasło.'),
  })
  .superRefine((v, ctx) => {
    if (v.newPassword !== v.newPasswordConfirm) {
      ctx.addIssue({ code: 'custom', message: 'Hasła nie są takie same.', path: ['newPasswordConfirm'] })
    }
    if (v.currentPassword === v.newPassword) {
      ctx.addIssue({ code: 'custom', message: 'Nowe hasło musi różnić się od obecnego.', path: ['newPassword'] })
    }
  })
export type ChangePasswordFormValues = z.infer<typeof changePasswordFormSchema>

export const sessionDtoSchema = z.object({
  id: z.string(),
  deviceName: z.string().nullable(),
  createdAt: z.string(),
  lastSeenAt: z.string(),
  current: z.boolean(),
})
export type SessionDto = z.infer<typeof sessionDtoSchema>
export const sessionsResponseSchema = z.object({ items: z.array(sessionDtoSchema) })

export const passkeyDtoSchema = z.object({
  credentialId: z.string(),
  deviceName: z.string().nullable(),
  createdAt: z.string(),
  lastUsedAt: z.string().nullable(),
})
export type PasskeyDto = z.infer<typeof passkeyDtoSchema>
export const passkeysResponseSchema = z.object({ items: z.array(passkeyDtoSchema) })
export const revokedResponseSchema = z.object({ revoked: z.number().int() })
