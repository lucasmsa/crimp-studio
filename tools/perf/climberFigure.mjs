/* Screenshots the prototype climber on /problems. Dev server on 5194 first.
   Run: node tools/perf/climberFigure.mjs <wall.json> <out dir> <seed> <grade> [look:step,look:step]
   Without the last argument it lists the solved steps. */
import fs from 'node:fs'
import path from 'node:path'
import { open } from './lib.mjs'

const [wallFile, out, seedArg, gradeArg, plan = ''] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
const wall = JSON.parse(fs.readFileSync(wallFile, 'utf8'))
const [seed, grade] = [Number(seedArg), Number(gradeArg)]
const { browser, page } = await open({ port: 5194, dpr: 3, w: 1440, h: 1000, wall, path: '/problems' })
page.on('pageerror', (e) => console.log('ERR', e.message))
await page.addInitScript(([seed, grade]) => { const p = Worker.prototype.postMessage; Worker.prototype.postMessage = function (m, ...r) { if (m?.request) m = { ...m, request: { ...m.request, slots: [], seed, targetGrade: grade } }; return p.call(this, m, ...r) } }, [seed, grade])
await page.reload()
await page.getByTestId('set-problem-button').click({ timeout: 60000 })
await page.waitForFunction(() => window.__steps, null, { timeout: 60000 })
await page.waitForTimeout(1500)
if (!plan) console.log(await page.getByTestId('problem-grade').innerText(), (await page.evaluate(() => window.__steps)).map((x, i) => `${i} ${x.limb}>${x.to}@${x.y}${x.dynamic ? '!' : ''} [${x.LF},${x.RF}]`).join('\n'))
for (const shot of plan.split(',').filter(Boolean)) {
  const [look, step] = shot.split(':')
  await page.evaluate(([look, step]) => { window.__fig = { look, step }; window.dispatchEvent(new Event('fig')) }, [look, Number(step)])
  await page.waitForTimeout(900)
  const box = await page.getByTestId('problem-wall').boundingBox()
  await page.screenshot({ path: path.join(out, `${look}-${step}.png`), clip: { x: box.x + box.width / 2 - 300, y: box.y + 25, width: 600, height: box.height - 50 } })
}
await browser.close()
