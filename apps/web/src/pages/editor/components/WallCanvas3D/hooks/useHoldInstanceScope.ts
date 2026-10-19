import { createContext, useContext, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { HoldInstanceBatches } from '../utils/holdInstanceBatches'
import { createHoldInstanceMaterial } from '../utils/holdInstanceMaterials'
import { SCENE_STYLE } from '../config/sceneStyleConfig'

/** The batches holds below draw through; null draws each hold as its own meshes */
export const HoldInstanceContext = createContext<HoldInstanceBatches | null>(null)

export function useHoldInstanceBatches() {
  return useContext(HoldInstanceContext)
}

/**
 * Batches for the holds under one panel. Their root sits at the panel's
 * origin, so a bend moves the batches with the panel and only a hold's own
 * spring changes what is written per instance. Synced in every drawn frame,
 * after the springs have advanced and before the scene is drawn.
 */
export function useHoldInstanceScope() {
  const root = useMemo(() => new THREE.Group(), [])
  /* Only the toon rig is instanced; the standard rig keeps its per-hold
     materials with grip bump maps */
  const batches = useMemo(
    () => (SCENE_STYLE === 'toon' ? new HoldInstanceBatches(root, createHoldInstanceMaterial) : null),
    [root],
  )

  useEffect(() => () => batches?.dispose(), [batches])

  useFrame(() => {
    batches?.sync()
  })

  return { root, batches }
}
