import type { z } from 'zod'
import { ERROR_CODES, errorResponseSchema } from '@/shared/api-error'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly field?: string
  readonly retryAfter?: number

  constructor(status: number, code: string, message: string, field?: string, retryAfter?: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.field = field
    this.retryAfter = retryAfter
  }

  /** Sesja wygasła lub jej brak (nie mylić z błędnym hasłem). */
  get isUnauthorized(): boolean {
    return this.code === ERROR_CODES.UNAUTHORIZED
  }

  get isNetwork(): boolean {
    return this.status === 0
  }

  get isServerError(): boolean {
    return this.status >= 500 || this.status === 0
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}

interface RequestOptions<S extends z.ZodType | undefined> {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  schema?: S
  signal?: AbortSignal
}

export async function apiFetch<S extends z.ZodType | undefined = undefined>(
  path: string,
  { method = 'GET', body, schema, signal }: RequestOptions<S> = {},
): Promise<S extends z.ZodType ? z.infer<S> : void> {
  let res: Response
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'content-type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    })
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause
    throw new ApiError(0, ERROR_CODES.NETWORK, 'Brak połączenia z internetem.')
  }

  if (!res.ok) {
    const parsed = errorResponseSchema.safeParse(await res.json().catch(() => null))
    const retryAfter = Number(res.headers.get('retry-after')) || undefined
    if (parsed.success) {
      const { code, message, field } = parsed.data.error
      throw new ApiError(res.status, code, message, field, retryAfter)
    }
    throw new ApiError(res.status, ERROR_CODES.INTERNAL, 'Coś poszło nie tak. Spróbuj ponownie.')
  }

  if (res.status === 204 || !schema) return undefined as never
  return schema.parse(await res.json()) as never
}
