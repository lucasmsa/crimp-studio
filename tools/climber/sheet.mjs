/* A climb as a contact sheet, on a plain wall at any angle. Dev server first:
     pnpm --filter @crimp-studio/web exec vite --port 5194 --strictPort
     node tools/climber/sheet.mjs --out=<file.jpg> [--climb=grid|cut|grips|close] [--type=jug] [--angle=30] [--grade=4] [--seed=1] [--from=0] [--to=99] [--count=20] [--columns=5] [--turn=35] [--still=1] [--focus=RH --far=0.9] [--model=0..5] [--who=mannequin|man|woman]
   model picks one model of each hold type by its place in the list, without it each hold gets its own.
   turn=0 looks straight at the wall, 90 looks along it from the climber's right. */
import fs from 'node:fs'
import { chromium } from '@playwright/test'

const given = Object.fromEntries(process.argv.slice(2).map((a) => /^--([^=]+)=(.*)$/.exec(a)?.slice(1) ?? []))
const o = { port: 5194, climb: 'grid', angle: 30, grade: 4, seed: 1, from: 0, to: 99, count: 20, columns: 5, turn: 35, model: -1, type: 'jug', tall: 0.07, still: 0, focus: 'body', far: 4.2, who: 'mannequin', w: 380, h: 420, ...given }
const number = (key) => Number(o[key])
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal'] })
const page = await browser.newPage()
page.on('console', (m) => (m.type() === 'error' || /^(planned|hips)/.test(m.text())) && console.log(m.text().slice(0, 400)))
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message))
await page.goto(`http://localhost:${o.port}/`)
await page.addScriptTag({ type: 'module', url: '/dev/climbSheet.ts' })
await page.waitForFunction(() => 'drawSheet' in window)
const url = await page.evaluate((r) => window.drawSheet(r), {
  climb: o.climb, focus: o.focus, type: o.type, who: o.who, tile: [number('w'), number('h')],
  ...Object.fromEntries(['angle', 'grade', 'seed', 'from', 'to', 'count', 'columns', 'turn', 'still', 'far', 'model', 'tall'].map((key) => [key, number(key)])),
})
fs.writeFileSync(o.out, Buffer.from(url.split(',')[1], 'base64'))
await browser.close()
