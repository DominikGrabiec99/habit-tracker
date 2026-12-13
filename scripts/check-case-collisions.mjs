// Windows i macOS mają systemy plików bez rozróżniania wielkości liter: przy `TaskForm.tsx` i `taskForm.ts`
// import `./TaskForm` trafia w zły plik i build pada. Skrypt (część `npm run lint`) pilnuje, żeby w jednym
// katalogu nie było dwóch modułów, których nazwy bez rozszerzenia różnią się tylko wielkością liter.
import { readdirSync } from 'node:fs'
import { join, relative } from 'node:path'

const root = process.cwd()
const found = []

function scan(dir) {
  const byKey = new Map()
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (e.name !== 'node_modules') scan(join(dir, e.name))
      continue
    }
    const stem = e.name.replace(/(\.test)?\.[cm]?[jt]sx?$/, (_m, test) => (test ? '#test' : ''))
    const stems = byKey.get(stem.toLowerCase()) ?? new Set()
    stems.add(stem)
    byKey.set(stem.toLowerCase(), stems)
  }
  for (const stems of byKey.values()) {
    if (stems.size > 1) found.push([...stems].map((s) => relative(root, join(dir, s))).join(' ↔ '))
  }
}

for (const d of ['src', 'tests', 'scripts']) scan(join(root, d))

if (found.length > 0) {
  console.error('Pliki różniące się tylko wielkością liter (build na Windows/macOS się wysypie):')
  for (const f of found) console.error(`  ${f}`)
  process.exit(1)
}
