import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '@/i18n'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { PLAIN_LOOK } from '@/stores/utils/holdLook'
import { ToolRail } from '../components/ToolRail'
import { SelectionPanel } from '../components/SelectionPanel'
import { LOOK_OPEN_KEY } from '../components/LookOptions/hooks/useLookExpanded'
import { volumeFamilyOf } from '../config/volumeFamilies'
import { WOOD_SWATCHES } from '../config/holdSwatches'

const store = () => useWallStore.getState()
const history = () => useWallStore.temporal.getState().pastStates.length

function placeVolumes() {
  store().setSelectedHoldType('volume')
  store().setSelectedVariant('vol_tetra_squat')
  store().addHold(store().wall.faces.rootId, 100, 150)
  store().addHold(store().wall.faces.rootId, 300, 350)
  useWallStore.temporal.getState().clear()
}

describe('hold styles in the rail and popover', () => {
  beforeEach(() => {
    localStorage.clear()
    useWallStore.getState().replaceWall(createDefaultWall())
    useWallStore.setState({ selectedHoldType: 'jug', variantByType: {}, volumeFamily: 'plywood', armedLook: PLAIN_LOOK })
    store().setEditorMode('holds')
  })
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('shows family tabs for volumes only', () => {
    render(<ToolRail />)
    expect(screen.queryByTestId('volume-families')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('place-hold-type-volume'))

    expect(screen.getByTestId('volume-family-plywood')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByTestId(/^place-variant-vol_/)).toHaveLength(6)
  })

  it('arms a family and shows its shapes', () => {
    render(<ToolRail />)
    fireEvent.click(screen.getByTestId('place-hold-type-volume'))

    fireEvent.click(screen.getByTestId('volume-family-macro'))

    expect(store().volumeFamily).toBe('macro')
    expect(screen.getAllByTestId(/^place-variant-vol_/).every((chip) => chip.dataset.testid!.startsWith('place-variant-vol_macro_'))).toBe(true)
  })

  it('rebuilds a selected group in another family as one undo step', () => {
    placeVolumes()
    store().setEditorMode('select')
    store().selectHolds(store().wall.holds.map((hold) => hold.id))
    render(<ToolRail />)

    fireEvent.click(screen.getByTestId('volume-family-fibreglass'))

    expect(store().wall.holds.map((hold) => hold.variant)).toEqual(['vol_glass_tetra_squat', 'vol_glass_tetra_squat'])
    expect(history()).toBe(1)
    expect(screen.getByTestId('volume-family-fibreglass')).toHaveAttribute('aria-pressed', 'true')
  })

  it('keeps LOOK collapsed until asked, and remembers it open', () => {
    const first = render(<ToolRail />)
    expect(screen.queryByTestId('rail-look-options')).not.toBeInTheDocument()
    expect(screen.getByTestId('rail-look-summary')).toHaveTextContent('Green')

    fireEvent.click(screen.getByTestId('rail-look-toggle'))
    expect(localStorage.getItem(LOOK_OPEN_KEY)).toBe('true')
    first.unmount()
    render(<ToolRail />)

    expect(screen.getByTestId('rail-look-options')).toBeInTheDocument()
  })

  it('still opens LOOK when the browser refuses storage', () => {
    const refuseLook = (key: string) => {
      if (key === LOOK_OPEN_KEY) throw new Error('blocked')
      return null
    }
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuseLook)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuseLook)
    render(<ToolRail />)

    fireEvent.click(screen.getByTestId('rail-look-toggle'))

    expect(screen.getByTestId('rail-look-options')).toBeInTheDocument()
  })

  it('arms the look of the next hold when nothing is selected', () => {
    localStorage.setItem(LOOK_OPEN_KEY, 'true')
    render(<ToolRail />)

    fireEvent.click(screen.getByTestId('rail-look-finish-dualtex'))
    fireEvent.click(screen.getByTestId('rail-look-chalk'))
    store().addHold(store().wall.faces.rootId, 200, 250)

    expect(store().wall.holds[0]).toMatchObject({ finish: 'dualtex', chalk: true })
    expect(screen.getByTestId('rail-look-summary')).toHaveTextContent('Green, dual-tex, chalked')
  })

  it('swaps the colours for wood tones on Wood, and a colour pick returns the hold to plain', () => {
    localStorage.setItem(LOOK_OPEN_KEY, 'true')
    store().addHold(store().wall.faces.rootId, 200, 250)
    const [hold] = store().wall.holds
    store().selectHold(hold.id)
    render(<SelectionPanel />)

    fireEvent.click(screen.getByTestId('hold-look-finish-wood'))
    expect(screen.getByTestId('hold-look-swatches-walnut')).toBeInTheDocument()
    expect(screen.queryByTestId('hold-look-swatches-blue')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId('hold-look-swatches-walnut'))
    expect(store().wall.holds[0]).toMatchObject({ finish: 'wood', color: WOOD_SWATCHES[3].hex })

    fireEvent.click(screen.getByTestId('hold-look-finish-plain'))
    fireEvent.click(screen.getByTestId('hold-look-swatches-blue'))

    expect(store().wall.holds[0].finish).toBeUndefined()
    expect(screen.getByTestId('hold-look-summary')).toHaveTextContent('Blue')
  })

  it('chalks every hold on the wall from one link, as one undo step', () => {
    localStorage.setItem(LOOK_OPEN_KEY, 'true')
    placeVolumes()
    store().selectHold(store().wall.holds[0].id)
    render(<SelectionPanel />)

    fireEvent.click(screen.getByTestId('hold-look-chalk-every'))

    expect(store().wall.holds.every((hold) => hold.chalk)).toBe(true)
    expect(store().wall.holds.every((hold) => volumeFamilyOf(hold.variant) === 'plywood')).toBe(true)
    expect(history()).toBe(1)
  })
})
