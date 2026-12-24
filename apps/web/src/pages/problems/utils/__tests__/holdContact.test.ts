import * as THREE from 'three'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { fingerBones, frameAt, planMotion, type Contacts, type GenHold, type HoldType } from '@crimp-studio/route-gen'
import { getModelVariants } from '@/pages/editor/components/WallCanvas3D/utils/holdModels'
import { HAND, LOADED } from '../../../../../../../packages/route-gen/src/config/grips'
import { distanceField } from '../../../../../../../packages/route-gen/src/grasp/distanceField'
import { pointIntoFrame, type HoldShape } from '../../../../../../../packages/route-gen/src/grasp/holdShape'
import { DEFAULT_CLIMBER } from '../../config/problemsConfig'
import { holdShapeOf } from '../holdShapes'
import { placeParts } from '../placeParts'
import { serveModelsFromDisk } from './support/modelsFromDisk'

const ANGLE = 20
/** Half the thickness of a fingertip and of the shoe's toe, as modelled in climber.glb */
const FINGER_CM = .8, THUMB_CM = 1, TOE = { along: 15.6, up: .8, radius: 1.8 }
/** ADR-033: nothing further than this off the surface, or inside it */
const MOST_CM = .5

const surface = (hold: GenHold) => ({
  position: new THREE.Vector3(...hold.position).multiplyScalar(.01),
  quaternion: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(ANGLE)),
})
const onWall = (id: string, x: number, up: number, type: HoldType): GenHold => {
  const a = THREE.MathUtils.degToRad(ANGLE)
  return { id, type, sizeCm: 10, panelAngleDeg: ANGLE, position: [x, 30 + up * Math.cos(a), up * Math.sin(a)] }
}

beforeAll(serveModelsFromDisk)
afterAll(() => {
  THREE.DefaultLoadingManager.setURLModifier(undefined)
  vi.unstubAllGlobals()
})

const MODELS = (['jug', 'crimp', 'sloper', 'pinch', 'pocket', 'volume'] as const).flatMap((type) => getModelVariants(type).map(({ variant }) => ({ type, variant })))

describe('hands and feet on every hold model', { timeout: 60_000 }, () => {
  it.each(MODELS)('$type $variant', async ({ type, variant }) => {
    const hand = onWall('hand', 22, 150, type), foot = onWall('foot', 28, 40, type)
    const shapes: Record<string, HoldShape> = {}
    for (const hold of [hand, foot]) shapes[hold.id] = (await holdShapeOf({ type, variant, size: 10 }, surface(hold)))!
    const start: Contacts = { LH: onWall('low', -28, 140, 'jug'), RH: onWall('from', 34, 112, 'jug'), LF: onWall('left', -24, 12, 'jug'), RF: foot }
    const motion = planMotion({ start, steps: [{ limb: 'RH', to: hand, dynamic: false, difficulty: 1, stance: { ...start, RH: hand } }], cruxIndex: -1 }, DEFAULT_CLIMBER, shapes)
    const frame = frameAt(motion, motion.seconds), field = distanceField(shapes.hand), { heightCm } = DEFAULT_CLIMBER

    const heights = fingerBones('RH', frame.hands.RH, frame.limbs.RH.end, DEFAULT_CLIMBER).flatMap(({ part, at, along }) => {
      const isThumb = part.startsWith('thumb'), [finger, bone] = isThumb ? [-1, Number(part.at(-1))] : [Number(part.at(-3)), Number(part.at(-1))]
      const length = (isThumb ? HAND.thumb.bones[bone] : HAND.fingers[finger][bone]) * heightCm
      return [.5, 1].map((share) => {
        const point = at.map((value, axis) => value + along[axis] * length * share) as [number, number, number]
        return { carries: share === 1 && bone === 2 && (LOADED[type] ?? [0, 1, 2, 3]).includes(finger), off: field.at(...pointIntoFrame(shapes.hand.frame, point)) - (isThumb ? THUMB_CM : FINGER_CM) }
      })
    })
    expect(Math.min(...heights.map(({ off }) => off))).toBeGreaterThan(-MOST_CM)
    expect(Math.max(...heights.filter(({ carries }) => carries).map(({ off }) => off))).toBeLessThan(MOST_CM)

    const toes = new THREE.Vector3(0, TOE.along, TOE.up).multiplyScalar(.01).applyMatrix4(placeParts(frame, DEFAULT_CLIMBER).foot_R).multiplyScalar(100)
    const off = distanceField(shapes.foot).at(...pointIntoFrame(shapes.foot.frame, toes.toArray())) - TOE.radius
    expect(Math.abs(off)).toBeLessThan(MOST_CM)
  })
})
