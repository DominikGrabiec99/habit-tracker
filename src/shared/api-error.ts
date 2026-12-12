import { z } from 'zod'

export const ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  INVALID_SETUP_CODE: 'INVALID_SETUP_CODE',
  SETUP_DONE: 'SETUP_DONE',
  SETUP_UNAVAILABLE: 'SETUP_UNAVAILABLE',
  PASSKEY_FAILED: 'PASSKEY_FAILED',
  CHALLENGE_EXPIRED: 'CHALLENGE_EXPIRED',
  TOO_MANY_ATTEMPTS: 'TOO_MANY_ATTEMPTS',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  INTERNAL: 'INTERNAL',
  PUSH_NOT_CONFIGURED: 'PUSH_NOT_CONFIGURED',
  LIMIT_REACHED: 'LIMIT_REACHED',
  NETWORK: 'NETWORK',
} as const

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES]

export const errorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    field: z.string().optional(),
  }),
})

export type ErrorResponse = z.infer<typeof errorResponseSchema>
