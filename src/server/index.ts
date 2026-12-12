import { app } from './app'
import { runScheduled } from './cron'
import type { Env } from './env'

export default {
  fetch: app.fetch,
  scheduled: (controller: ScheduledController, env: Env, ctx: ExecutionContext): void => {
    ctx.waitUntil(runScheduled(env, new Date(controller.scheduledTime)))
  },
} satisfies ExportedHandler<Env>
