import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { csrf } from 'hono/csrf'
import { ERROR_CODES } from '@/shared/api-error'
import type { AppEnv } from './env'
import { AppError, notFound, onError, requireJson } from './middleware/errors'
import { sessionMiddleware } from './middleware/session'
import { authRoutes } from './routes/auth'
import { calendarRoutes, icsFeedHandler } from './routes/calendar'
import { exportRoutes } from './routes/export'
import { goalRoutes } from './routes/goals'
import { habitRoutes } from './routes/habits'
import { journalRoutes } from './routes/journal'
import { planRoutes } from './routes/plan'
import { projectRoutes } from './routes/projects'
import { pushRoutes } from './routes/push'
import { reviewRoutes } from './routes/reviews'
import { settingsRoutes } from './routes/settings'
import { setupRoutes } from './routes/setup'
import { statsRoutes } from './routes/stats'
import { tagRoutes } from './routes/tags'
import { taskRoutes } from './routes/tasks'
import { todayRoutes } from './routes/today'

export const app = new Hono<AppEnv>().basePath('/api')

app.onError(onError)
app.notFound(notFound)

export const MAX_BODY_BYTES = 16 * 1024

app.use(
  bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: () => {
      throw new AppError(413, ERROR_CODES.PAYLOAD_TOO_LARGE, 'Żądanie jest zbyt duże.')
    },
  }),
)
app.use(csrf())
app.use(requireJson)
app.use(sessionMiddleware)

app.route('/setup', setupRoutes)
app.route('/auth', authRoutes)
app.route('/habits', habitRoutes)
app.route('/today', todayRoutes)
app.route('/tasks', taskRoutes)
app.route('/tags', tagRoutes)
app.route('/goals', goalRoutes)
app.route('/plan', planRoutes)
app.route('/journal', journalRoutes)
app.route('/stats', statsRoutes)
app.route('/reviews', reviewRoutes)
app.route('/calendar', calendarRoutes)
app.get('/calendar.ics', icsFeedHandler)
app.route('/settings', settingsRoutes)
app.route('/push', pushRoutes)
app.route('/projects', projectRoutes)
app.route('/export', exportRoutes)
