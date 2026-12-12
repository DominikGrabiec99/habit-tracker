import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import globals from 'globals'
import tseslint from 'typescript-eslint'

// Zasada zależności warstw komponentów (Atomic Design) — zob. CLAUDE.md, „Komponenty UI i ikony”.
// Dodatkowo klient i `shared` nigdy nie importują kodu serwera ani bazy (`server/`, `db/`),
// a `features/` nie importuje `routes/` (trasy składają widoki z features, nie odwrotnie).
const serverAndDb = ['@/server', '@/server/**', '@/db', '@/db/**', '**/server/**', '**/db/**']
const serverAndDbMsg = 'kod klienta i `shared` nie importuje `server/` ani `db/` (współdzielone typy i schematy trzymaj w `src/shared`)'

function restrict(group, message) {
  return { 'no-restricted-imports': ['error', { patterns: [{ group, message }] }] }
}

function layerRules() {
  const featuresAndRoutes = ['**/features/**', '**/routes/**']
  const layers = [
    { dir: 'atoms', forbidden: ['**/molecules/**', '**/organisms/**', ...featuresAndRoutes], msg: 'atoms mogą importować tylko lib/ i inne atoms' },
    { dir: 'molecules', forbidden: ['**/organisms/**', ...featuresAndRoutes], msg: 'molecules mogą importować tylko atoms' },
    { dir: 'organisms', forbidden: featuresAndRoutes, msg: 'organisms mogą importować atoms i molecules, ale nie features/routes' },
  ]
  return [
    // Najpierw ogólna reguła (klient + shared), potem węższe nadpisania — dla tego samego pliku liczy się ostatnia,
    // więc każda węższa lista powtarza `serverAndDb`.
    { files: ['src/client/**/*.{ts,tsx}', 'src/shared/**/*.ts'], rules: restrict(serverAndDb, serverAndDbMsg) },
    {
      files: ['src/client/features/**/*.{ts,tsx}'],
      rules: restrict([...serverAndDb, '**/routes/**'], 'features nie importuje routes/ ani server/ i db/'),
    },
    ...layers.map(({ dir, forbidden, msg }) => ({
      files: [`src/client/components/${dir}/**/*.{ts,tsx}`],
      rules: restrict([...serverAndDb, ...forbidden], `${msg}; nie importuj też server/ ani db/`),
    })),
  ]
}

export default tseslint.config(
  {
    ignores: ['dist', '.wrangler', 'node_modules', 'src/client/routeTree.gen.ts', 'drizzle/meta', 'playwright-report', 'test-results'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/client/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    // Pliki tras eksportują `Route` obok komponentów — to wzorzec TanStack Router.
    files: ['src/client/routes/**/*.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
  ...layerRules(),
  {
    files: ['src/sw/**/*.ts'],
    languageOptions: { globals: globals.serviceworker },
  },
  {
    files: ['scripts/**/*.mjs', '*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
)
