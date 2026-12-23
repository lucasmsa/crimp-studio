/* Plays the climber figure on /problems and screenshots it on the way up. Dev server first:
     pnpm --filter @crimp-studio/web exec vite --port 5194 --strictPort
     node tools/perf/climb.mjs --wall=<wall.json> --out=<dir> --seed=1 --grade=4 [--every=1500] [--theme=dark] [--turn=260] [--zoom=6] [--pause=1] [--perf=1] [--view=page] [--own=1] [--reduced=1] [--w=1440 --h=1000]
   --own=1 sets problems on the wall's own holds only. */
import fs from 'node:fs'
import path from 'node:path'
import { args, open, sample } from './lib.mjs'

const o = args({ port: '5194', seed: '1', grade: '4', every: '1500', theme: 'light', own: '1', reduced: '0', w: '1440', h: '1000', dpr: '2', view: 'wall', turn: '0', zoom: '0' })
const { browser, page } = await open({ port: o.port, dpr: +o.dpr, w: +o.w, h: +o.h, wall: JSON.parse(fs.readFileSync(o.wall, 'utf8')), path: '/problems' })
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message))
page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 300)))
await page.emulateMedia({ reducedMotion: o.reduced === '1' ? 'reduce' : 'no-preference' })
await page.addInitScript((theme) => localStorage.setItem('crimp-studio-theme', JSON.stringify({ state: { theme }, version: 0 })), o.theme)
await page.addInitScript(([seed, targetGrade, own]) => {
  const post = Worker.prototype.postMessage
  Worker.prototype.postMessage = function (m, ...rest) {
    return post.call(this, m?.request ? { ...m, request: { ...m.request, ...(own ? { slots: [] } : {}), seed, targetGrade } } : m, ...rest)
  }
}, [+o.seed, +o.grade, o.own === '1'])
await page.reload()
await page.getByTestId('set-problem-button').click({ timeout: 60000 })
const controls = page.getByTestId('climb-controls')
await controls.waitFor({ timeout: 90000 })
await page.waitForTimeout(1500)
if (+o.turn) {
  const box = await page.getByTestId('problem-wall').boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + 60)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + +o.turn, box.y + 60, { steps: 8 })
  await page.mouse.up()
  await page.waitForTimeout(800)
}
if (+o.zoom) {
  const box = await page.getByTestId('problem-wall').boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  for (let i = 0; i < +o.zoom; i++) { await page.mouse.wheel(0, -240); await page.waitForTimeout(150) }
}
const shoot = async (name) => {
  const box = await page.getByTestId('problem-wall').boundingBox()
  await page.screenshot({ path: path.join(o.out, `${name}.png`), ...(o.view === 'page' ? {} : { clip: { x: box.x + box.width / 2 - 260, y: box.y, width: 520, height: box.height } }) })
}
console.log(await page.getByTestId('problem-name').innerText(), await page.getByTestId('problem-grade').innerText())
await shoot('00-waiting')
await page.getByTestId('climb-play').click()
if (o.perf) console.log(await sample(page, 6000))
if (o.pause) {
  await page.waitForTimeout(2500)
  await page.getByTestId('climb-pause').click()
  await page.mouse.move(5, 5)
  await page.waitForTimeout(500)
  const still = () => page.getByTestId('problem-wall').screenshot()
  const before = await still()
  await page.waitForTimeout(1500)
  console.log('still while paused', before.equals(await still()))
  await shoot('paused')
  await page.getByTestId('climb-play').click()
}
for (let i = 1; i < 60 && (await controls.getAttribute('data-phase')) === 'climbing'; i++) {
  await page.waitForTimeout(+o.every)
  await shoot(String(i).padStart(2, '0'))
}
console.log('ends', await controls.getAttribute('data-phase'))
await browser.close()
