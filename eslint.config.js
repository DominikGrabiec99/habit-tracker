import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import globals from 'globals'
import tseslint from 'typescript-eslint'

// Zasada zależności warstw komponentów (Atomic Design) — zob. CLAUDE.md, „Komponenty UI i ikony”.
function layerRules() {
  const featuresAndRoutes = ['**/features/**', '**/routes/**']
  const layers = [
    { dir: 'atoms', forbidden: ['**/molecules/**', '**/organisms/**', ...featuresAndRoutes], msg: 'atoms mogą importować tylko lib/ i inne atoms' },
    { dir: 'molecules', forbidden: ['**/organisms/**', ...featuresAndRoutes], msg: 'molecules mogą importować tylko atoms' },
    { dir: 'organisms', forbidden: featuresAndRoutes, msg: 'organisms mogą importować atoms i molecules, ale nie features/routes' },
  ]
  return layers.map(({ dir, forbidden, msg }) => ({
    files: [`src/client/components/${dir}/**/*.{ts,tsx}`],
    rules: { 'no-restricted-imports': ['error', { patterns: [{ group: forbidden, message: msg }] }] },
  }))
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
