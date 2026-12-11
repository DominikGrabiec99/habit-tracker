import { app } from './app'
import type { Env } from './env'

export default {
  fetch: app.fetch,
  scheduled: async (_controller: ScheduledController, _env: Env, _ctx: ExecutionContext): Promise<void> => {},
} satisfies ExportedHandler<Env>
