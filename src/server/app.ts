import { Hono } from 'hono'
import { csrf } from 'hono/csrf'
import type { AppEnv } from './env'
import { notFound, onError, requireJson } from './middleware/errors'
import { sessionMiddleware } from './middleware/session'
import { authRoutes } from './routes/auth'
import { setupRoutes } from './routes/setup'

export const app = new Hono<AppEnv>().basePath('/api')

app.onError(onError)
app.notFound(notFound)

app.use(csrf())
app.use(requireJson)
app.use(sessionMiddleware)

app.route('/setup', setupRoutes)
app.route('/auth', authRoutes)
