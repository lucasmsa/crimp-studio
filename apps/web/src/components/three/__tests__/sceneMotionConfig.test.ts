import { expect, it } from 'vitest'
import { getSceneMotionConfig } from '../sceneMotionConfig'

it('floats and turns the landing shoe by default', () => {
  const motion = getSceneMotionConfig({ reduced: false })

  expect(motion.float.speed).toBeGreaterThan(0)
  expect(motion.autoRotate).toBe(true)
})

it('holds the landing shoe still under reduced motion', () => {
  const motion = getSceneMotionConfig({ reduced: true })

  expect(motion.float).toEqual({ speed: 0, rotationIntensity: 0, floatIntensity: 0 })
  expect(motion.autoRotate).toBe(false)
})
