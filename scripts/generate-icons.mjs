// Generuje ikony PWA (PNG) z ikony lucide CircleCheck na akcencie #2F6B4F.
// Uruchom: node scripts/generate-icons.mjs  (PNG są w repo, skrypt trzeba puścić tylko po zmianie wyglądu).
import { mkdirSync, writeFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'

// Dynamiczny import po zmiennej: tsc (tsconfig.node) nie wciąga typów Reacta/DOM do projektu skryptów.
const iconModule = 'lucide-react/dist/esm/icons/circle-check.mjs'
const { __iconData } = await import(iconModule)

const ACCENT = '#2F6B4F'
const OUT = new URL('../public/icons/', import.meta.url)
mkdirSync(OUT, { recursive: true })

const shapes = __iconData.node
  .map(([tag, { key: _key, ...attrs }]) => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`)
  .join('')

/** `scale` = jaka część boku zajmuje ikona; `radius` = zaokrąglenie tła (0 = pełne pole, np. maskable / iOS). */
function svg(size, scale, radius) {
  const icon = size * scale
  const offset = (size - icon) / 2
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
<rect width="${size}" height="${size}" rx="${radius}" fill="${ACCENT}"/>
<g transform="translate(${offset} ${offset}) scale(${icon / 24})" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${shapes}</g></svg>`
}

const targets = [
  ['icon-192.png', 192, 0.62, 192 * 0.22],
  ['icon-512.png', 512, 0.62, 512 * 0.22],
  // Maskable: pełne tło, ikona w bezpiecznej strefie (80% środka).
  ['icon-maskable-512.png', 512, 0.5, 0],
  ['apple-touch-icon.png', 180, 0.62, 0],
]
for (const [name, size, scale, radius] of targets) {
  writeFileSync(new URL(name, OUT), new Resvg(svg(size, scale, radius)).render().asPng())
  console.log(`public/icons/${name}`)
}
