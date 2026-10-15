/**
 * Bakes the hold card's pictures from the editor's own rendering.
 *
 *   pnpm dev --port 5191            (apps/web, any port; set THUMBS_URL)
 *   node tools/thumbs/capture.mjs   [file-prefix ...]
 *
 * Opens the development-only /__thumbs page once per picture, waits for the
 * hold to load and settle, and writes a 128px WebP to apps/web/public/thumbs/.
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
const page = await browser.newPage({ viewport: { width: 640, height: 640 } })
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
  const dataUrl = await page.evaluate((size) => window.__thumbWebp(size), SIZE)
  const bytes = Buffer.from(dataUrl.split(',')[1], 'base64')
  await writeFile(`${OUT_DIR}${shot.file}.webp`, bytes)
  console.log(`${shot.file}.webp ${bytes.length} B`)
}

await browser.close()
