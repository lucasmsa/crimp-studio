import { describe, expect, it } from 'vitest'
import { SPRING } from '@/lib/motion'
import { holdSpringProps, unwrapRotation } from '../holdSpring'

const base = {
  visualScale: 1,
  isDeleting: false,
  isDraggingAny: false,
  isCarried: false,
  reduced: false,
  posX: 0.5,
  posY: 1.2,
  rotationZ: 0,
}

const deg = (value: number) => (value * Math.PI) / 180

describe('holdSpringProps', () => {
  it('starts only the scale from a fixed value, so a rotate or a return animates from where the hold is', () => {
    /* react-spring 10 records a restated `from` as the start of the next
       animation; restating px, py and rz every render made R and a refused drop
       jump to their goal in one frame */
    const props = holdSpringProps(base)

    expect(Object.keys(props.from)).toEqual(['scale'])
  })

  it('springs a refused drop back even when the drag flag is still set on the release render', () => {
    /* The pointer handler clears its drag flag after the store drops the hold,
       so the render that sends the hold home still reads "dragging" */
    const props = holdSpringProps({ ...base, isDraggingAny: true, isCarried: false })

    expect(props.immediate('px')).toBe(false)
    expect(props.immediate('py')).toBe(false)
  })

  it('follows the pointer without lag while the hold is carried', () => {
    const props = holdSpringProps({ ...base, isCarried: true })

    expect(props.immediate('px')).toBe(true)
    expect(props.immediate('rz')).toBe(false)
  })

  it('uses the hold spring for every key', () => {
    const props = holdSpringProps(base)

    for (const key of ['scale', 'px', 'py', 'rz']) {
      expect(props.config(key)).toMatchObject(SPRING.hold)
    }
  })

  it('clamps the delete shrink so scale never passes zero', () => {
    const props = holdSpringProps({ ...base, isDeleting: true })

    expect(props.config('scale')).toMatchObject({ ...SPRING.hold, clamp: true })
  })

  it('lands every key at once under reduced motion', () => {
    const props = holdSpringProps({ ...base, reduced: true })

    for (const key of ['scale', 'px', 'py', 'rz']) {
      expect(props.immediate(key)).toBe(true)
    }
  })
})

describe('unwrapRotation', () => {
  it('turns the short way from 0 to 350 degrees', () => {
    expect(unwrapRotation(0, deg(350))).toBeCloseTo(deg(-10))
  })

  it('keeps turning the same way press after press', () => {
    expect(unwrapRotation(deg(-10), deg(340))).toBeCloseTo(deg(-20))
  })

  it('finds the nearest turn from an angle already past a full turn', () => {
    expect(unwrapRotation(deg(710), deg(0))).toBeCloseTo(deg(720))
  })
})
