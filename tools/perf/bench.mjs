// node tools/perf/bench.mjs --port=4400 --holds=200 --dpr=2 --label=base [--out=dir]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { args, open, sample } from './lib.mjs'
import { seed } from './seed.mjs'

/* Wall u,v (cm) to screen px at 1440x900 and the editor's default framing */
const ux = (u) => 459 + u * 1.305
const vy = (v) => 833 - v * 1.302

/**
 * Frame times, GL work and React commits for idle, a single-hold drag, a growing
 * box select, a group drag and an orbit, on a seeded wall of `holds` holds.
 */
export async function runBench({ port, holds, dpr = 2, label = 'run', out }) {
  const N = +holds, DPR = +dpr
  const wall = seed(N)
  const { browser, page, bytes } = await open({ dpr: DPR, wall, port })
  /* The editor is its own chunk: wait for it to mount before waiting for its overlay to leave */
  await page.waitForSelector('[data-testid="tool-rail"]', { timeout: 60000 })
  await page.waitForSelector('[data-testid="editor-loading"]', { state: 'detached', timeout: 60000 })
  const readyMs = Math.round(await page.evaluate(() => window.__perf.overlayGoneAt ?? performance.now()))
  await page.waitForTimeout(2500)
  const holdChip = await page.locator('text=/^\\d+ HOLDS?$/i').first().textContent().catch(() => null)

  const canvas = await (await page.$('canvas')).boundingBox()
  const sweep = async (x0, y0, dx, dy, ms) => {
    const steps = Math.round(ms / 16)
    for (let i = 0; i <= steps; i++) {
      const a = Math.sin((i / steps) * Math.PI * 2)
      await page.mouse.move(x0 + dx * a, y0 + dy * a)
      await page.waitForTimeout(16)
    }
  }
  const parking = () => page.mouse.move(canvas.x + 5, canvas.y + canvas.height - 5)
  const results = { label, holds: N, dpr: DPR, holdChip, readyMs, glbBytes: bytes.glb, glbCount: bytes.glbCount }

  await parking()
  results.idle = await sample(page, 3000)

  /* Place Holds armed, nothing selected, no button down: the pointer crosses
     holds and gaps, which is when the placement glow plans a landing per move */
  await page.click('[data-testid="tool-holds"]')
  await page.keyboard.press('Escape')
  results.hoverPlace = await sample(page, 3000, () => sweep(ux(150), vy(200), 120, 90, 3000))
  await parking()
  await page.waitForTimeout(300)

  if (N > 0) {
    const h = wall.wall.holds.find((x) => x.type !== 'volume' && Math.abs(x.u - 200) < 30 && Math.abs(x.v - 180) < 40) || wall.wall.holds.at(-1)
    await page.click('[data-testid="tool-holds"]')
    await page.mouse.move(ux(h.u), vy(h.v))
    await page.mouse.down()
    results.dragHold = await sample(page, 3000, () => sweep(ux(h.u), vy(h.v), 12, 10, 3000))
    await page.mouse.move(ux(h.u), vy(h.v)); await page.mouse.up()
    await page.keyboard.press('Escape')

    await page.click('[data-testid="tool-select"]')
    const bx = ux(25), by = vy(25)
    await page.mouse.move(bx, by); await page.mouse.down()
    results.boxSelect = await sample(page, 3000, async () => {
      const steps = 180
      for (let i = 1; i <= steps; i++) { await page.mouse.move(bx + (i / steps) * 250, by - (i / steps) * 250); await page.waitForTimeout(16) }
    })
    await page.mouse.up()
    await page.waitForTimeout(300)

    const gx = ux(120), gy = vy(120)
    await page.mouse.move(gx, gy); await page.mouse.down()
    results.dragGroup = await sample(page, 3000, () => sweep(gx, gy, 10, 8, 3000))
    await page.mouse.move(gx, gy); await page.mouse.up()
    await page.keyboard.press('Escape')
  }

  // A press in the room left of the wall orbits
  await page.click('[data-testid="tool-holds"]')
  const ox = canvas.x + 200, oy = canvas.y + canvas.height / 2
  await page.mouse.move(ox, oy); await page.mouse.down()
  results.orbit = await sample(page, 3000, () => sweep(ox, oy, 160, 40, 3000))
  await page.mouse.up()
  await parking()
  await page.waitForTimeout(1500)
  results.idleAfter = await sample(page, 2000)

  results.gl = await page.evaluate(() => ({ texLive: window.__perf.texLive, texCreated: window.__perf.texCreated, bufLive: window.__perf.bufLive, programs: window.__perf.programs, heapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) }))
  if (out) {
    fs.appendFileSync(path.join(out, 'results.jsonl'), JSON.stringify(results) + '\n')
    await page.screenshot({ path: path.join(out, `shot-${label}-${N}-dpr${DPR}.png`), timeout: 15000 }).catch(() => {})
  }
  await browser.close()
  return results
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const a = args({ port: '4400', holds: '0', dpr: '2', label: 'run' })
  console.log(JSON.stringify(await runBench(a)))
}
