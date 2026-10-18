import { useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Globals } from '@react-spring/three'
import { useWallStore } from '@/stores/wallStore'

/* react-spring/three advances its springs inside the canvas's own frame, and
   applying a sprung value only asks for a frame when none is pending, which it
   always is mid-frame. So a spring in flight says so here, and the scene asks
   for the next frame on its behalf */
let springsAdvanced = false
Globals.assign({
  willAdvance: () => {
    springsAdvanced = true
  },
})

/**
 * The editor canvas draws only when asked (frameloop "demand"), so a still wall
 * costs no GPU work. Every wall edit asks for a frame, which is what starts a
 * hold's spring, a seam flash, a trim's fall or a refit; springs in flight keep
 * asking until they land. Loops that move the camera or a panel without a
 * spring ask from their own frame while they are still travelling.
 */
export function useDemandFrames() {
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => useWallStore.subscribe(() => invalidate()), [invalidate])

  useFrame(() => {
    if (!springsAdvanced) return
    springsAdvanced = false
    invalidate()
  })
}
