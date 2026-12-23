import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

export default defineConfig(async () => {
  const migrations = await readD1Migrations('drizzle')
  return {
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.toml' },
        miniflare: {
          bindings: { TEST_MIGRATIONS: migrations, SETUP_CODE: 'test-setup-code-123' },
        },
      }),
    ],
    test: {
      // Test kontrastu czyta tokeny z CSS (`?raw`) — bez tego Vitest podstawia pusty moduł.
      css: { include: [/tokens\.css/] },
      include: ['tests/api/**/*.test.ts', 'src/**/*.test.ts', 'scripts/**/*.test.ts'],
      setupFiles: ['./tests/setup/apply-migrations.ts'],
    },
  }
})
