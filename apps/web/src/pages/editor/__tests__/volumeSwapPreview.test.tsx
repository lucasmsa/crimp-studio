import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import '@/i18n'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { useSwapPreviewStore } from '@/stores/swapPreview'
import { useUnavailableReasonStore } from '@/stores/unavailableReason'
import { PLAIN_LOOK } from '@/stores/utils/holdLook'
import { planSwap } from '@/stores/utils/volumeSwap'
import { SelectionPanel } from '../components/SelectionPanel'
import { volumeFacets } from '../components/WallCanvas3D/utils/volumeFacets'

const store = () => useWallStore.getState()
const dropping = () => useSwapPreviewStore.getState().droppingHoldIds
const outward = (facet: ReturnType<typeof volumeFacets>[number]) => new THREE.Vector3(0, 0, 1).applyQuaternion(facet.frame.quaternion).z
const TOP = volumeFacets({ type: 'volume', variant: 'vol_box', size: 10 }).reduce((best, facet) => (outward(facet) > outward(best) ? facet : best)).index

/** A Plywood BOX with a crimp on its top, the box selected */
function boxCarryingCrimp() {
  store().setSelectedHoldType('volume')
  store().setSelectedVariant('vol_box')
  store().addHold(store().wall.faces.rootId, 200, 250)
  const box = store().wall.holds[0].id
  store().setSelectedHoldType('crimp')
  store().addHoldOnFacet(box, TOP, 0, 0)
  const crimp = store().wall.holds.find((hold) => hold.type === 'crimp')!.id
  store().selectHolds([box])
  return { box, crimp }
}

describe('a volume swap names the holds it would take off before the click (ADR-018)', () => {
  beforeEach(() => {
    localStorage.clear()
    store().replaceWall(createDefaultWall())
    useWallStore.setState({ selectedHoldType: 'jug', variantByType: {}, volumeFamily: 'plywood', armedLook: PLAIN_LOOK, placedHoldId: null })
    store().setEditorMode('holds')
    useSwapPreviewStore.getState().clear()
    useUnavailableReasonStore.setState({ reason: null })
  })
  afterEach(cleanup)

  it('counts and marks them while a family is hovered, and lets go when the pointer leaves', () => {
    const { crimp } = boxCarryingCrimp()
    render(<SelectionPanel />)

    fireEvent.pointerEnter(screen.getByTestId('volume-family-macro'))

    expect(dropping()).toEqual([crimp])
    expect(screen.getByTestId('hold-unavailable-reason')).toHaveTextContent('1 hold would come off this volume')

    fireEvent.pointerLeave(screen.getByTestId('volume-family-macro'))

    expect(dropping()).toEqual([])
    expect(screen.queryByTestId('hold-unavailable-reason')).not.toBeInTheDocument()
  })

  it('names nothing for a family that keeps them', () => {
    boxCarryingCrimp()
    render(<SelectionPanel />)

    fireEvent.pointerEnter(screen.getByTestId('volume-family-fibreglass'))

    expect(dropping()).toEqual([])
    expect(screen.queryByTestId('hold-unavailable-reason')).not.toBeInTheDocument()
  })

  it('takes them off on the click and says how many came off', () => {
    const { crimp } = boxCarryingCrimp()
    render(<SelectionPanel />)

    fireEvent.pointerEnter(screen.getByTestId('volume-family-macro'))
    act(() => { fireEvent.click(screen.getByTestId('volume-family-macro')) })

    expect(store().wall.holds.find((hold) => hold.id === crimp)).toBeUndefined()
    expect(dropping()).toEqual([])
    expect(screen.getByTestId('hold-unavailable-reason')).toHaveTextContent('1 hold came off the volume')
  })

  it('marks, for each shape tile hovered, the holds that shape would take off', () => {
    const { box } = boxCarryingCrimp()
    render(<SelectionPanel />)
    const volume = () => store().wall.holds.find((hold) => hold.id === box)!

    for (const tile of screen.getAllByTestId(/^place-variant-vol_/)) {
      const variant = tile.dataset.testid!.replace('place-variant-', '')
      const plan = planSwap(store().wall.faces, store().wall.holds, [{ ...volume(), variant }])

      fireEvent.pointerEnter(tile)

      expect([variant, dropping()]).toEqual([variant, variant === volume().variant ? [] : plan.droppedHoldIds])
      fireEvent.pointerLeave(tile)
    }
  })
})
