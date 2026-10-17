// node tools/perf/load.mjs --port=4400 [--runs=3]
import { fileURLToPath } from 'node:url'
import { args, open } from './lib.mjs'

/** First paint, bytes and GLBs fetched, and time to a usable editor, per route; medians of `runs` loads */
export async function runLoad({ port, runs = 3 }) {
  const summary = {}
  for (const route of ['/', '/about', '/editor']) {
    const all = []
    for (let i = 0; i < +runs; i++) {
      const { browser, page, bytes } = await open({ port, path: route })
      await page.waitForLoadState('networkidle').catch(() => {})
      const r = await page.evaluate(() => {
        const fcp = performance.getEntriesByType('paint').find((e) => e.name === 'first-contentful-paint')
        const res = performance.getEntriesByType('resource')
        const glb = res.filter((e) => e.name.endsWith('.glb'))
        return { fcp: fcp ? Math.round(fcp.startTime) : null, glbCount: glb.length }
      })
      if (route === '/editor') {
        /* The editor is its own chunk: wait for it to mount before waiting for its overlay to leave */
        await page.waitForSelector('[data-testid="tool-rail"]', { timeout: 60000 })
        await page.waitForSelector('[data-testid="editor-loading"]', { state: 'detached', timeout: 60000 })
        r.editorReady = Math.round(await page.evaluate(() => window.__perf.overlayGoneAt ?? performance.now()))
      }
      all.push({ ...r, glbBytes: bytes.glb, jsBytes: bytes.js, totalBytes: bytes.total })
      await browser.close()
    }
    const med = (k) => { const v = all.map((x) => x[k]).filter((x) => x != null).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null }
    summary[route] = { fcp: med('fcp'), glbCount: med('glbCount'), glbBytes: med('glbBytes'), jsBytes: med('jsBytes'), totalBytes: med('totalBytes'), editorReady: med('editorReady'), runs: all }
  }
  return summary
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const a = args({ port: '4400', runs: '3' })
  console.log(JSON.stringify(await runLoad(a), null, 1))
}
