import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import type { HoldInstanceBatches } from '../utils/holdInstanceBatches'
import { holdInstanceSlots, type HoldInstanceAppearance } from '../utils/holdInstanceSlots'

type Attachment = ReturnType<HoldInstanceBatches['attach']>

/**
 * Draws a hold through its panel's batches while it is mounted. The returned
 * ref goes on the hold's stand-in mesh, whose transform the batches copy. The
 * slots say what to draw and how it looks; they are rebuilt only when the
 * appearance changes, since a drag re-renders every hold on the panel.
 */
export function useHoldInstance(
  batches: HoldInstanceBatches | null,
  appearance: HoldInstanceAppearance,
  /** Where box selection finds the hold; left out while it pops off */
  meshRef?: React.Ref<THREE.Mesh>,
) {
  const invalidate = useThree((state) => state.invalidate)
  const [proxy, setProxy] = useState<THREE.Mesh | null>(null)
  const attachment = useRef<Attachment | null>(null)

  const { geometry, map, layers, outline, color, emissive, emissiveIntensity, opacity, fade } = appearance
  const slots = useMemo(
    () => (batches ? holdInstanceSlots({ geometry, map, layers, outline, color, emissive, emissiveIntensity, opacity, fade }) : []),
    [batches, geometry, map, layers, outline, color, emissive, emissiveIntensity, opacity, fade],
  )

  useLayoutEffect(() => {
    if (!proxy || !meshRef) return
    assignRef(meshRef, proxy)
    return () => assignRef(meshRef, null)
  }, [proxy, meshRef])

  useLayoutEffect(() => {
    if (!batches || !proxy) return
    const attached = batches.attach(proxy)
    attachment.current = attached
    return () => {
      attached.detach()
      attachment.current = null
      invalidate()
    }
  }, [batches, proxy, invalidate])

  /* After the attach above, so a new stand-in gets its slots in the same commit */
  useLayoutEffect(() => {
    if (attachment.current?.setSlots(slots)) invalidate()
  }, [slots, proxy, batches, invalidate])

  return setProxy
}

function assignRef(ref: React.Ref<THREE.Mesh>, mesh: THREE.Mesh | null) {
  if (typeof ref === 'function') ref(mesh)
  else if (ref) (ref as React.RefObject<THREE.Mesh | null>).current = mesh
}
