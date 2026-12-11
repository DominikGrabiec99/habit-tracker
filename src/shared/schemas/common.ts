import { z } from 'zod'

export const deviceNameSchema = z.string().trim().min(1).max(60).optional()
