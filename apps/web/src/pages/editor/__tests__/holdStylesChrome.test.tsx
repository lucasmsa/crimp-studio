import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import '@/i18n'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { PLAIN_LOOK } from '@/stores/utils/holdLook'
import { ToolRail } from '../components/ToolRail'
import { SelectionPanel } from '../components/SelectionPanel'
import { volumeFamilyOf } from '../config/volumeFamilies'
import { WOOD_SWATCHES } from '../config/holdSwatches'

const store = () => useWallStore.getState()
const history = () => useWallStore.temporal.getState().pastStates.length
const root = () => store().wall.faces.rootId

function placeVolumes() {
  store().setSelectedHoldType('volume')
  store().setSelectedVariant('vol_tetra_squat')
  store().addHold(root(), 100, 150)
  store().addHold(root(), 300, 350)
  useWallStore.temporal.getState().clear()
}

describe('hold styles on the rail and the hold card', () => {
  beforeEach(() => {
    localStorage.clear()
    useWallStore.getState().replaceWall(createDefaultWall())
    useWallStore.setState({ selectedHoldType: 'jug', variantByType: {}, volumeFamily: 'plywood', armedLook: PLAIN_LOOK, placedHoldId: null })
    store().setEditorMode('holds')
  })
  afterEach(cleanup)

  it('keeps model and look off the rail, whatever type is armed', () => {
    render(<ToolRail />)

    fireEvent.click(screen.getByTestId('place-hold-type-volume'))

    expect(screen.getByTestId('placement-options')).toBeInTheDocument()
    expect(screen.queryByTestId('volume-families')).not.toBeInTheDocument()
    expect(screen.queryByTestId(/^place-variant-/)).not.toBeInTheDocument()
    expect(screen.queryByTestId('hold-look')).not.toBeInTheDocument()
  })

  it('opens the card on the hold a tap placed, with its models as pictures', () => {
    store().setSelectedHoldType('volume')
    render(<SelectionPanel />)

    act(() => store().addHold(root(), 200, 250))

    expect(screen.getByTestId('hold-popover')).toBeInTheDocument()
    expect(screen.getByTestId('volume-family-plywood')).toHaveAttribute('aria-pressed', 'true')
    const tiles = screen.getAllByTestId(/^place-variant-vol_/)
    expect(tiles).toHaveLength(6)
    expect(tiles[0].querySelector('img')).toHaveAttribute('src', '/thumbs/model-vol_tetra_tall.webp')
    expect(tiles[0].querySelector('img')).toHaveAttribute('loading', 'lazy')
    expect(tiles[0].querySelector('img')).toHaveAttribute(
      'srcset',
      '/thumbs/model-vol_tetra_tall.webp 128w, /thumbs/model-vol_tetra_tall@2x.webp 256w, /thumbs/model-vol_tetra_tall@3x.webp 384w',
    )
    expect(tiles.map((tile) => tile.textContent)).toEqual(['TETRA', 'SQUAT', 'RIDGE', 'RAIL', 'RAMP', 'BOX'])
  })

  it('shows a jug its own models, with no family row', () => {
    render(<SelectionPanel />)

    act(() => store().addHold(root(), 200, 250))

    expect(screen.queryByTestId('volume-families')).not.toBeInTheDocument()
    expect(screen.getAllByTestId(/^place-variant-ch/).map((tile) => tile.textContent)).toEqual(['BUCKET', 'SCOOP', 'HORN', 'MOON'])
  })

  it('makes the next tap place what the card last set on the placed hold', () => {
    store().setSelectedHoldType('volume')
    render(<SelectionPanel />)
    act(() => store().addHold(root(), 100, 150))

    fireEvent.click(screen.getByTestId('volume-family-macro'))
    fireEvent.click(screen.getByTestId('place-variant-vol_macro_ramp'))
    fireEvent.click(screen.getByTestId('hold-look-finish-dualtex'))
    fireEvent.click(screen.getByTestId('hold-look-chalk'))
    act(() => store().addHold(root(), 300, 350))

    const [first, second] = store().wall.holds
    expect(first).toMatchObject({ variant: 'vol_macro_ramp', finish: 'dualtex', chalk: true })
    expect(second).toMatchObject({ variant: 'vol_macro_ramp', finish: 'dualtex', chalk: true })
    expect(store().selectedHoldIds).toEqual([second.id])
  })

  it('rolls within the family on Random, and leaves the next tap on random', () => {
    placeVolumes()
    store().selectHold(store().wall.holds[0].id)
    store().setVolumeFamily('fibreglass')
    store().setHoldsFamily([store().wall.holds[0].id], 'fibreglass')
    render(<SelectionPanel />)

    for (let roll = 0; roll < 6; roll++) fireEvent.click(screen.getByTestId('place-variant-random'))

    expect(volumeFamilyOf(store().wall.holds[0].variant)).toBe('fibreglass')
    expect(store().variantByType.volume).toBeNull()
    expect(screen.getByTestId('place-variant-random')).toHaveAttribute('aria-pressed', 'true')
  })

  it('turns a type click on the rail into the next placement, not a retype of the hold just placed', () => {
    render(<><ToolRail /><SelectionPanel /></>)
    act(() => store().addHold(root(), 200, 250))

    fireEvent.click(screen.getByTestId('place-hold-type-crimp'))

    expect(store().wall.holds[0].type).toBe('jug')
    expect(store().selectedHoldType).toBe('crimp')
    expect(store().selectedHoldIds).toEqual([])
    expect(screen.queryByTestId('hold-popover')).not.toBeInTheDocument()
  })

  it('leaves focus where it was when a placement opens the card', async () => {
    render(<SelectionPanel />)

    act(() => store().addHold(root(), 200, 250))
    await act(() => new Promise((resolve) => requestAnimationFrame(resolve)))

    expect(screen.getByTestId('hold-popover').contains(document.activeElement)).toBe(false)
  })

  it('puts focus on the card itself when a selection opens it, so no control shows a focus ring', async () => {
    placeVolumes()
    store().setEditorMode('select')
    render(<SelectionPanel />)

    act(() => store().selectHolds([store().wall.holds[0].id]))
    await act(() => new Promise((resolve) => requestAnimationFrame(resolve)))

    expect(document.activeElement).toBe(screen.getByTestId('hold-popover'))
    expect(document.activeElement).not.toBe(screen.getByTestId('close-selection'))
  })

  it('keeps Tab and Shift+Tab inside the card when focus sits on the card itself', async () => {
    placeVolumes()
    store().setEditorMode('select')
    render(<SelectionPanel />)
    act(() => store().selectHolds([store().wall.holds[0].id]))
    await act(() => new Promise((resolve) => requestAnimationFrame(resolve)))
    const card = screen.getByTestId('hold-popover')

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })

    expect(card.contains(document.activeElement)).toBe(true)
    expect(document.activeElement).not.toBe(card)
  })

  it('fills the selected family segment without pressing it out of line with its neighbours', () => {
    placeVolumes()
    store().setEditorMode('select')
    store().selectHolds([store().wall.holds[0].id])
    render(<SelectionPanel />)

    const segments = ['plywood', 'fibreglass', 'macro'].map((family) => screen.getByTestId(`volume-family-${family}`))

    expect(segments[0]).toHaveAttribute('aria-pressed', 'true')
    for (const segment of segments) expect(segment.className).not.toMatch(/translate/)
  })

  it('rebuilds a selected group in another family as one undo step', () => {
    placeVolumes()
    store().setEditorMode('select')
    store().selectHolds(store().wall.holds.map((hold) => hold.id))
    render(<SelectionPanel />)

    fireEvent.click(screen.getByTestId('volume-family-fibreglass'))

    expect(store().wall.holds.map((hold) => hold.variant)).toEqual(['vol_glass_tetra_squat', 'vol_glass_tetra_squat'])
    expect(history()).toBe(1)
    expect(screen.getByTestId('volume-family-fibreglass')).toHaveAttribute('aria-pressed', 'true')
  })

  it('leads every finish and chalk with a drawn glyph, not a picture', () => {
    render(<SelectionPanel />)
    act(() => store().addHold(root(), 200, 250))

    for (const finish of ['plain', 'dualtex', 'wood']) {
      const button = screen.getByTestId(`hold-look-finish-${finish}`)
      expect(button.querySelector(`[data-testid="hold-look-finish-glyph-${finish}"]`)).toHaveAttribute('aria-hidden', 'true')
      expect(button.querySelector('img')).toBeNull()
    }
    expect(screen.getByTestId('hold-look-chalk').querySelector('[data-testid="hold-look-chalk-glyph"]')).not.toBeNull()
    expect(screen.getByTestId('hold-look-chalk').querySelector('img')).toBeNull()
  })

  it('leads every volume family with its glyph', () => {
    placeVolumes()
    store().setEditorMode('select')
    store().selectHolds([store().wall.holds[0].id])
    render(<SelectionPanel />)

    for (const family of ['plywood', 'fibreglass', 'macro']) {
      const segment = screen.getByTestId(`volume-family-${family}`)
      expect(segment.querySelector(`[data-testid="volume-family-glyph-${family}"]`)).toHaveAttribute('aria-hidden', 'true')
      expect(segment.querySelector('img')).toBeNull()
    }
  })

  it('swaps the colours for wood tones on Wood, and a colour pick returns the hold to plain', () => {
    render(<SelectionPanel />)
    act(() => store().addHold(root(), 200, 250))

    fireEvent.click(screen.getByTestId('hold-look-finish-wood'))
    expect(screen.getByTestId('hold-look-swatches-walnut')).toBeInTheDocument()
    expect(screen.queryByTestId('hold-look-swatches-blue')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId('hold-look-swatches-walnut'))
    expect(store().wall.holds[0]).toMatchObject({ finish: 'wood', color: WOOD_SWATCHES[3].hex })

    fireEvent.click(screen.getByTestId('hold-look-finish-plain'))
    fireEvent.click(screen.getByTestId('hold-look-swatches-blue'))

    expect(store().wall.holds[0].finish).toBeUndefined()
    expect(screen.getByTestId('hold-look-swatches-blue')).toHaveAttribute('aria-pressed', 'true')
  })

  it('chalks every hold on the wall from one link, as one undo step', () => {
    placeVolumes()
    store().selectHold(store().wall.holds[0].id)
    render(<SelectionPanel />)

    fireEvent.click(screen.getByTestId('hold-look-chalk-every'))

    expect(store().wall.holds.every((hold) => hold.chalk)).toBe(true)
    expect(store().wall.holds.every((hold) => volumeFamilyOf(hold.variant) === 'plywood')).toBe(true)
    expect(history()).toBe(1)
  })
})
