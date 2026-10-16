/**
 * Bakes the hold card's pictures from the editor's own rendering.
 *
 *   pnpm dev --port 5191            (apps/web, any port; set THUMBS_URL)
 *   node tools/thumbs/capture.mjs   [file-prefix ...]
 *
 * Opens the development-only /__thumbs page once per picture, waits for the
 * hold to load and settle, and writes WebPs to apps/web/public/thumbs/: 128px
 * for every picture, plus @2x (256px) and @3x (384px) for the model tiles.
 * The list of pictures comes from the page itself (buildThumbCatalog), so the
 * app and this script never disagree on what exists. Uses the installed Chrome
 * on Metal: the bundled browser's SwiftShader renders at a few frames a second.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const BASE_URL = process.env.THUMBS_URL ?? 'http://localhost:5191'
const OUT_DIR = fileURLToPath(new URL('../../apps/web/public/thumbs/', import.meta.url))
const SIZE = 128
const only = process.argv.slice(2)

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal'] })
const page = await browser.newPage({ viewport: { width: 1600, height: 1600 } })
page.on('pageerror', (error) => console.error('page error:', error.message))

await page.goto(`${BASE_URL}/__thumbs`)
await page.waitForFunction(() => Array.isArray(window.__thumbCatalog))
const catalog = await page.evaluate(() => window.__thumbCatalog)
const shots = only.length ? catalog.filter((shot) => only.some((prefix) => shot.file.startsWith(prefix))) : catalog

await mkdir(OUT_DIR, { recursive: true })
for (const shot of shots) {
  const query = new URLSearchParams({ ...shot, chalk: String(shot.chalk) })
  await page.goto(`${BASE_URL}/__thumbs?${query}`)
  await page.waitForFunction(() => window.__thumbReady === true, null, { timeout: 30_000 })
  const densities = await page.evaluate((entry) => window.__thumbDensities(entry), shot)
  for (const density of densities) {
    const dataUrl = await page.evaluate((size) => window.__thumbWebp(size), SIZE * density)
    const bytes = Buffer.from(dataUrl.split(',')[1], 'base64')
    const name = density === 1 ? `${shot.file}.webp` : `${shot.file}@${density}x.webp`
    await writeFile(`${OUT_DIR}${name}`, bytes)
    console.log(`${name} ${bytes.length} B`)
  }
}

await browser.close()
