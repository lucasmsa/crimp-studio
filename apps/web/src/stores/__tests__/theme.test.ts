import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useResolvedTheme, useThemeStore } from '../theme'

describe('theme preference', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
    useThemeStore.setState(useThemeStore.getInitialState(), true)
  })

  it('starts new visitors in Cream paper', () => {
    expect(useThemeStore.getInitialState().theme).toBe('light')
  })

  it('restores an explicit saved dark preference', async () => {
    localStorage.setItem('crimp-studio-theme', JSON.stringify({ state: { theme: 'dark' }, version: 0 }))

    await useThemeStore.persist.rehydrate()

    expect(useThemeStore.getState().theme).toBe('dark')
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
  })

  it('cycles all choices and writes the choice to the document and storage', () => {
    useThemeStore.getState().setTheme('light')

    for (const theme of ['dark', 'system', 'light']) {
      useThemeStore.getState().cycleTheme()

      expect(useThemeStore.getState().theme).toBe(theme)
      expect(document.documentElement).toHaveAttribute('data-theme', theme)
      expect(JSON.parse(localStorage.getItem('crimp-studio-theme')!).state.theme).toBe(theme)
    }
  })

  it('follows system changes only when system is selected and cleans up the listener', () => {
    let change: ((event: MediaQueryListEvent) => void) | undefined
    const removeEventListener = vi.fn()
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: true,
      addEventListener: (_: string, listener: typeof change) => { change = listener },
      removeEventListener,
    })))
    useThemeStore.getState().setTheme('system')
    const { result, unmount } = renderHook(useResolvedTheme)

    expect(result.current).toBe('dark')
    act(() => { change?.({ matches: false } as MediaQueryListEvent) })
    expect(result.current).toBe('light')
    act(() => { useThemeStore.getState().setTheme('dark') })
    act(() => { change?.({ matches: false } as MediaQueryListEvent) })
    expect(result.current).toBe('dark')

    unmount()
    expect(removeEventListener).toHaveBeenCalledWith('change', change)
    vi.unstubAllGlobals()
  })
})
