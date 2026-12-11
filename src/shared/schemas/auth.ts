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
