import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

export const HERE = path.dirname(fileURLToPath(import.meta.url))

/** `--port=4400 --holds=200` into { port: '4400', holds: '200' }, with defaults */
export function args(defaults) {
  const out = { ...defaults }
  for (const a of process.argv.slice(2)) {
    const m = /^--([^=]+)=(.*)$/.exec(a)
    if (m) out[m[1]] = m[2]
  }
  out.out = path.resolve(out.out ?? path.join(HERE, 'out'))
  fs.mkdirSync(out.out, { recursive: true })
  return out
}

// Installed before any page script: counts GL work per frame, React commits per renderer, long tasks.
const INSTRUMENT = () => {
  const P = (window.__perf = {
    draws: 0, tris: 0, frames: 0, texLive: 0, texCreated: 0, bufLive: 0, programs: 0,
    commits: {}, longTasks: [], frameTimes: [], sampling: false, rendererNames: {},
    overlaySeenAt: null, overlayGoneAt: null,
  })
  /* When the editor's loading overlay leaves, timed in the page so nothing that waits
     on the network afterwards (late Rive files, say) can stretch it */
  const watchOverlay = () => {
    const present = !!document.querySelector('[data-testid="editor-loading"]')
    if (present && P.overlaySeenAt == null) P.overlaySeenAt = performance.now()
    if (!present && P.overlaySeenAt != null && P.overlayGoneAt == null) P.overlayGoneAt = performance.now()
  }
  new MutationObserver(watchOverlay).observe(document, { childList: true, subtree: true })
  const wrap = (proto) => {
    if (!proto) return
    const de = proto.drawElements, da = proto.drawArrays
    proto.drawElements = function (mode, count, ...r) { P.draws++; if (mode === 4) P.tris += count / 3; return de.call(this, mode, count, ...r) }
    proto.drawArrays = function (mode, first, count) { P.draws++; if (mode === 4) P.tris += count / 3; return da.call(this, mode, first, count) }
    for (const n of ['drawElementsInstanced', 'drawArraysInstanced']) {
      const f = proto[n]; if (f) proto[n] = function (...a) { P.draws++; return f.apply(this, a) }
    }
    const ct = proto.createTexture, dt = proto.deleteTexture
    proto.createTexture = function () { P.texLive++; P.texCreated++; return ct.call(this) }
    proto.deleteTexture = function (t) { if (t) P.texLive--; return dt.call(this, t) }
    const cb = proto.createBuffer, db = proto.deleteBuffer
    proto.createBuffer = function () { P.bufLive++; return cb.call(this) }
    proto.deleteBuffer = function (b) { if (b) P.bufLive--; return db.call(this, b) }
    const cp = proto.createProgram
    proto.createProgram = function () { P.programs++; return cp.call(this) }
  }
  wrap(window.WebGL2RenderingContext?.prototype)
  wrap(window.WebGLRenderingContext?.prototype)

  let id = 0
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, renderers: new Map(), isDisabled: false,
    inject(r) { id++; P.rendererNames[id] = r.rendererPackageName || 'unknown'; return id },
    onCommitFiberRoot(rid) { P.commits[rid] = (P.commits[rid] || 0) + 1 },
    onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, checkDCE() {},
  }
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) P.longTasks.push({ t: e.startTime, d: e.duration }) }).observe({ entryTypes: ['longtask'] }) } catch {}

  /* Time inside rAF callbacks, per frame, kept for frames that drew. With frameloop
     "demand" the rAF interval stops measuring work, since an idle tick costs nothing,
     so the work in frames that drew is what compares across both loops */
  const nativeRaf = window.requestAnimationFrame.bind(window)
  P.frameWork = []
  let frameT = -1, frameMs = 0, frameDraws = 0
  window.requestAnimationFrame = (cb) => nativeRaf((t) => {
    if (t !== frameT) {
      if (frameT >= 0 && P.sampling && P.draws !== frameDraws) P.frameWork.push(frameMs)
      frameT = t; frameMs = 0; frameDraws = P.draws
    }
    const s = performance.now()
    try { cb(t) } finally { frameMs += performance.now() - s }
  })

  let last = 0
  const tick = (t) => { if (P.sampling) { if (last) P.frameTimes.push(t - last); last = t } else last = 0; P.frames++; requestAnimationFrame(tick) }
  requestAnimationFrame(tick)
}

/**
 * Headless Chrome on Metal. The bundled Playwright Chromium falls back to
 * SwiftShader, which runs the editor at about 2fps and measures nothing useful.
 */
export async function open({ port, dpr = 2, w = 1440, h = 900, wall = null, path: route = '/editor' }) {
  const browser = await chromium.launch({
    channel: 'chrome',
    // Frame-rate limit off: frame times measure work, not the 60 Hz vsync wait
    args: ['--use-angle=metal', '--enable-precise-memory-info', '--disable-frame-rate-limit', '--ignore-gpu-blocklist'],
  })
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  await ctx.addInitScript(INSTRUMENT)
  if (wall) await ctx.addInitScript((doc) => { try { localStorage.setItem('crimp.wall.current', doc) } catch {} }, JSON.stringify(wall))
  const page = await ctx.newPage()
  /* Main-thread task time, which counts pointer handlers as well as frames */
  page.cdp = await ctx.newCDPSession(page)
  await page.cdp.send('Performance.enable')
  const bytes = { glb: 0, glbCount: 0, js: 0, total: 0 }
  page.on('response', async (r) => {
    try {
      const b = await r.body(); bytes.total += b.length
      if (r.url().endsWith('.glb')) { bytes.glb += b.length; bytes.glbCount++ }
      if (r.url().endsWith('.js')) bytes.js += b.length
    } catch {}
  })
  const t0 = Date.now()
  await page.goto(`http://localhost:${port}${route}`)
  return { browser, ctx, page, bytes, t0 }
}

const taskSeconds = async (page) => (await page.cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration').value

/** Sample rAF intervals, work per drawn frame, main-thread time and GL work for `ms` while `during` runs */
export async function sample(page, ms, during = async () => {}) {
  const task0 = await taskSeconds(page)
  await page.evaluate(() => { const P = window.__perf; P.frameWork = []; P.frameTimes = []; P.sampling = true; P._d0 = P.draws; P._t0 = P.tris; P._f0 = P.frames; P._c0 = { ...P.commits }; P._lt0 = P.longTasks.length; P._tc0 = P.texCreated; P._b0 = P.bufLive })
  const start = Date.now()
  await during()
  const left = ms - (Date.now() - start)
  if (left > 0) await page.waitForTimeout(left)
  const busyMsPerSec = +((await taskSeconds(page) - task0) * 1000 / ((Date.now() - start) / 1000)).toFixed(1)
  const measured = await page.evaluate(() => {
    const P = window.__perf; P.sampling = false
    const ft = [...P.frameTimes].sort((a, b) => a - b)
    const q = (p) => ft.length ? +ft[Math.min(ft.length - 1, Math.floor(p * ft.length))].toFixed(2) : null
    const frames = P.frames - P._f0
    const dur = ft.reduce((a, b) => a + b, 0) / 1000
    const commits = {}
    for (const k of Object.keys(P.commits)) commits[P.rendererNames[k] || k] = +(((P.commits[k] - (P._c0[k] || 0)) / dur).toFixed(1))
    const lt = P.longTasks.slice(P._lt0)
    const work = [...P.frameWork].sort((a, b) => a - b)
    const w = (p) => work.length ? +work[Math.min(work.length - 1, Math.floor(p * work.length))].toFixed(2) : null
    return {
      drawnFrames: work.length, workP50: w(0.5), workP95: w(0.95), drawsPerDrawnFrame: work.length ? Math.round((P.draws - P._d0) / work.length) : 0,
      fps: +(ft.length / dur).toFixed(1), p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1),
      drawsPerFrame: Math.round((P.draws - P._d0) / frames), trisPerFrame: Math.round((P.tris - P._t0) / frames),
      commitsPerSec: commits, longTasks: lt.length, longTaskMs: Math.round(lt.reduce((a, b) => a + b.d, 0)),
      heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
      texLive: P.texLive, bufLive: P.bufLive, programs: P.programs, texCreatedPerSec: +((P.texCreated - P._tc0) / dur).toFixed(1), bufDelta: P.bufLive - P._b0,
    }
  })
  return { ...measured, busyMsPerSec }
}
