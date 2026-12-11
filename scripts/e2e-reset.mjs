// Świeża lokalna baza D1 dla testów e2e: usuwa stary stan i stosuje migracje.
import { spawnSync } from 'node:child_process'
import { rmSync } from 'node:fs'

const STATE_DIR = '.wrangler/e2e-state'

rmSync(STATE_DIR, { recursive: true, force: true })

const result = spawnSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'habit-tracker', '--local', '--persist-to', STATE_DIR], {
  stdio: 'inherit',
  env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
})

process.exit(result.status ?? 1)
