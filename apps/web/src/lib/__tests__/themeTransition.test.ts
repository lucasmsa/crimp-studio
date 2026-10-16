import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { switchTheme, THEME_SWITCHING_CLASS } from '../themeTransition'

const root = document.documentElement

function flushFrames() {
  vi.advanceTimersByTime(100)
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => setTimeout(() => callback(0), 16))
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  root.classList.remove(THEME_SWITCHING_CLASS)
  Reflect.deleteProperty(document, 'startViewTransition')
})

describe('switchTheme', () => {
  it('swaps at once and stops control fades until the new theme paints, where view transitions are missing', () => {
    const update = vi.fn()

    switchTheme(update)

    expect(update).toHaveBeenCalledOnce()
    expect(root).toHaveClass(THEME_SWITCHING_CLASS)
    flushFrames()
    expect(root).not.toHaveClass(THEME_SWITCHING_CLASS)
  })

  it('cross-fades through a view transition when the browser has one', async () => {
    const update = vi.fn()
    let finish!: () => void
    const startViewTransition = vi.fn((callback: () => void) => {
      callback()
      return { finished: new Promise<void>((resolve) => { finish = resolve }) }
    })
    Object.assign(document, { startViewTransition })

    switchTheme(update)

    expect(startViewTransition).toHaveBeenCalledOnce()
    expect(update).toHaveBeenCalledOnce()
    expect(root).toHaveClass(THEME_SWITCHING_CLASS)
    finish()
    await vi.runAllTimersAsync()
    expect(root).not.toHaveClass(THEME_SWITCHING_CLASS)
  })

  it('swaps without the cross-fade under reduced motion', () => {
    const startViewTransition = vi.fn()
    Object.assign(document, { startViewTransition })
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })))
    const update = vi.fn()

    switchTheme(update)

    expect(startViewTransition).not.toHaveBeenCalled()
    expect(update).toHaveBeenCalledOnce()
  })
})
