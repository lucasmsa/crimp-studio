import { act, cleanup, render, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useEffect, useRef } from 'react'
import { createDefaultWall, useWallStore, type HeldHold } from '@/stores/wallStore'
import { RiveMoment } from '@/components/rive/RiveMoment'
import { useRiveMoment, type RiveMomentControls } from '../useRiveMoment'
import { useRivePlayback } from '../useRivePlayback'

/* Only the Rive runtime is faked: the hooks, the store and the playback rule run for real */
class FakeRive {
  static instances: FakeRive[] = []
  booleans = new Map<string, { value: boolean }>([['reduceMotion', { value: false }]])
  numbers = new Map<string, { value: number }>([['progress', { value: 0 }]])
  fired: string[] = []
  play = vi.fn()
  pause = vi.fn()
  cleanup = vi.fn()
  setTextRunValue = vi.fn()
  resizeDrawingSurfaceToCanvas = vi.fn()
  viewModelInstance = {
    boolean: (name: string) => this.booleans.get(name) ?? null,
    number: (name: string) => this.numbers.get(name) ?? null,
    trigger: (name: string) => ({ trigger: () => this.fired.push(name) }),
  }

  params: { onLoad: () => void; stateMachine: string; src: string }

  constructor(params: { onLoad: () => void; stateMachine: string; src: string }) {
    this.params = params
    FakeRive.instances.push(this)
    queueMicrotask(() => params.onLoad())
  }
}

vi.mock('@/lib/rive/loadRiveRuntime', () => ({
  loadRiveRuntime: () => Promise.resolve({ Rive: FakeRive, Layout: class {}, Fit: { Contain: 'contain', Cover: 'cover' } }),
}))

const SPEC = { src: '/rive/stamp-saved.riv', artboard: 'StampSavedRubber', stateMachine: 'Stamp' }

function mockReducedMotion(initial: boolean) {
  const listeners = new Set<() => void>()
  const query = {
    matches: initial,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }
  vi.stubGlobal('matchMedia', vi.fn(() => query))
  return { set(matches: boolean) { query.matches = matches; listeners.forEach((l) => l()) } }
}

const latest: { current: RiveMomentControls | null } = { current: null }
function Harness() {
  const moment = useRiveMoment(SPEC)
  useEffect(() => {
    latest.current = moment
  })
  return <RiveMoment canvasRef={moment.canvasRef} status={moment.status} />
}

async function mountMoment() {
  render(<Harness />)
  await waitFor(() => expect(latest.current?.status).toBe('ready'))
  return FakeRive.instances.at(-1)!
}

const carried = { id: 'h1', faceId: 'f1', u: 0, v: 0, clear: true, blockedHoldIds: [] } as unknown as HeldHold

beforeEach(() => {
  FakeRive.instances = []
  useWallStore.setState({ wall: createDefaultWall(), heldHolds: [], drawnSeam: null, shapePreview: null })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('useRiveMoment', () => {
  it('starts the moment on its state machine once the runtime loads', async () => {
    mockReducedMotion(false)

    const rive = await mountMoment()

    expect(rive.params.stateMachine).toBe('Stamp')
    expect(rive.params.src).toBe('/rive/stamp-saved.riv')
  })

  it('passes the reduced-motion setting in on load and follows it live', async () => {
    const media = mockReducedMotion(true)
    const rive = await mountMoment()

    expect(rive.booleans.get('reduceMotion')!.value).toBe(true)

    act(() => media.set(false))

    expect(rive.booleans.get('reduceMotion')!.value).toBe(false)
  })

  it('pauses while a hold is carried and plays again when it lands', async () => {
    mockReducedMotion(false)
    const rive = await mountMoment()

    act(() => useWallStore.setState({ heldHolds: [carried] }))

    expect(rive.pause).toHaveBeenCalled()

    act(() => useWallStore.setState({ heldHolds: [] }))

    expect(rive.play).toHaveBeenLastCalledWith()
    expect(rive.play.mock.invocationCallOrder.at(-1)!).toBeGreaterThan(rive.pause.mock.invocationCallOrder.at(-1)!)
  })

  it('fires triggers, sets numbers and replaces text runs', async () => {
    mockReducedMotion(false)
    const rive = await mountMoment()

    act(() => {
      latest.current!.fire('stamp')
      latest.current!.setNumber('progress', 60)
      latest.current!.setText('Word', 'SALVA')
    })

    expect(rive.fired).toEqual(['stamp'])
    expect(rive.numbers.get('progress')!.value).toBe(60)
    expect(rive.setTextRunValue).toHaveBeenCalledWith('Word', 'SALVA')
  })

  it('cleans the runtime up when the moment unmounts', async () => {
    mockReducedMotion(false)
    const rive = await mountMoment()

    cleanup()

    expect(rive.cleanup).toHaveBeenCalled()
  })
})

describe('useRivePlayback', () => {
  function setup() {
    let report: (entries: Array<{ isIntersecting: boolean }>) => void = () => {}
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: typeof report) { report = callback }
      observe() {}
      disconnect() {}
    })
    const element = document.createElement('canvas')
    const { result } = renderHook(() => {
      const ref = useRef<Element | null>(element)
      return useRivePlayback(ref)
    })
    return { result, report: (isIntersecting: boolean) => act(() => report([{ isIntersecting }])) }
  }

  it('plays while visible, on screen and idle', () => {
    const { result } = setup()

    expect(result.current).toBe(true)
  })

  it('stops when the canvas scrolls off screen', () => {
    const { result, report } = setup()

    report(false)

    expect(result.current).toBe(false)
  })

  it('stops when the tab goes to the background', () => {
    const { result } = setup()

    act(() => {
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
      document.dispatchEvent(new Event('visibilitychange'))
    })

    expect(result.current).toBe(false)
    vi.restoreAllMocks()
  })

  it('stops while a seam is drawn', () => {
    const { result } = setup()

    act(() => useWallStore.setState({ drawnSeam: {} as never }))

    expect(result.current).toBe(false)
  })

  it('stops while a pointer is held anywhere, as in an orbit, and resumes on release', () => {
    const { result } = setup()

    act(() => { window.dispatchEvent(new Event('pointerdown')) })
    expect(result.current).toBe(false)

    act(() => { window.dispatchEvent(new Event('pointerup')) })
    expect(result.current).toBe(true)
  })
})
