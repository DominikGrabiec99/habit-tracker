import type { z } from 'zod'

/** Mapuje błędy Zod na { pole: pierwszy komunikat }. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = issue.path.map(String).join('.')
    if (!(key in out)) out[key] = issue.message
  }
  return out
}
