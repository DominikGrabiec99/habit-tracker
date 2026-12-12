import { HTTPException } from 'hono/http-exception'
import type { Context, ErrorHandler, MiddlewareHandler, NotFoundHandler } from 'hono'
import type { ZodType, z } from 'zod'
import { ERROR_CODES, type ErrorCode, type ErrorResponse } from '@/shared/api-error'
import type { AppEnv } from '../env'

type ContentfulStatus = 400 | 401 | 403 | 404 | 409 | 413 | 429 | 500 | 503

export class AppError extends Error {
  constructor(
    public readonly status: ContentfulStatus,
    public readonly code: ErrorCode,
    message: string,
    public readonly field?: string,
    public readonly headers?: Record<string, string>,
  ) {
    super(message)
  }
}

export function errorBody(code: ErrorCode, message: string, field?: string): ErrorResponse {
  return { error: field ? { code, message, field } : { code, message } }
}

export const onError: ErrorHandler<AppEnv> = (err, c) => {
  if (err instanceof AppError) {
    if (err.headers) for (const [k, v] of Object.entries(err.headers)) c.header(k, v)
    return c.json(errorBody(err.code, err.message, err.field), err.status)
  }
  if (err instanceof HTTPException && err.status === 403) {
    return c.json(errorBody(ERROR_CODES.FORBIDDEN, 'Niedozwolone żądanie.'), 403)
  }
  // Celowo bez logowania body żądania (hasła, odpowiedzi WebAuthn).
  console.error('Unhandled error:', err instanceof Error ? err.name : 'unknown')
  return c.json(errorBody(ERROR_CODES.INTERNAL, 'Coś poszło nie tak. Spróbuj ponownie.'), 500)
}

export const notFound: NotFoundHandler<AppEnv> = (c) => c.json(errorBody(ERROR_CODES.NOT_FOUND, 'Nie znaleziono.'), 404)

/** Parsuje JSON z body i waliduje schematem Zod; błąd → 400 VALIDATION_ERROR (field = pierwsza ścieżka). */
export async function parseJson<S extends ZodType>(c: Context, schema: S): Promise<z.infer<S>> {
  let raw: unknown
  try {
    raw = await c.req.json()
  } catch {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Nieprawidłowe dane żądania.')
  }
  const result = schema.safeParse(raw)
  if (!result.success) {
    const issue = result.error.issues[0]
    const field = issue?.path.length ? issue.path.map(String).join('.') : undefined
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, issue?.message ?? 'Nieprawidłowe dane.', field)
  }
  return result.data
}

/** Waliduje parametry zapytania (query string) schematem Zod; błąd → 400 VALIDATION_ERROR. */
export function parseQuery<S extends ZodType>(c: Context, schema: S): z.infer<S> {
  const result = schema.safeParse(c.req.query())
  if (!result.success) {
    const issue = result.error.issues[0]
    const field = issue?.path.length ? issue.path.map(String).join('.') : undefined
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Nieprawidłowe parametry zapytania.', field)
  }
  return result.data
}

/** Wymaga Content-Type: application/json dla metod zmieniających stan (dodatkowa ochrona CSRF). */
export const requireJson: MiddlewareHandler = async (c, next) => {
  const method = c.req.method
  if ((method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') && c.req.header('content-length') !== '0') {
    const type = c.req.header('content-type') ?? ''
    if (c.req.raw.body && !type.toLowerCase().startsWith('application/json')) {
      throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Nieprawidłowe dane żądania.')
    }
  }
  await next()
}
