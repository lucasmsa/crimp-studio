import { useEffect } from 'react'
import * as THREE from 'three'
import { useSpring } from '@react-spring/three'
import { invalidate } from '@react-three/fiber'
import { colors } from '@/lib/colors'
import { DURATION, EASING } from '@/lib/motion'

const INK = new THREE.Color(colors.scene.outline)
const BRIGHT = new THREE.Color(colors.wall.surface)

/**
 * A seam a blade just made flashes bright, then is ink like the others. The
 * flash starts when the cut does, not when the panel renders: a panel renders
 * every frame while holds are carried, and restarting on each one kept the
 * newest seam blinking.
 */
export function useSeamFlash(cutAt: number | null) {
  const [{ glow }, api] = useSpring(() => ({ glow: 0 }), [])

  useEffect(() => {
    if (!cutAt) return
    /* Colour only, so it plays under reduced motion too: it says where the cut is */
    api.start({ from: { glow: 1 }, to: { glow: 0 }, config: { duration: DURATION.emphasis, easing: EASING.standard } })
    /* The canvas draws on demand; the flash's first step needs a frame */
    invalidate()
  }, [cutAt, api])

  const seamColor = glow.to((k) => `#${INK.clone().lerp(BRIGHT, k).getHexString()}`)
  return { glow, seamColor }
}
