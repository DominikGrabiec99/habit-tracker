import { z } from 'zod'

export const deviceNameSchema = z.string().trim().min(1).max(60).optional()

/** Dzień jako `YYYY-MM-DD` (Europe/Warsaw). */
export const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

/** Godzina `GG:MM`. */
export const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Podaj godzinę w formacie GG:MM.')
