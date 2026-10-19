import type { ReactNode } from 'react'
import type { Hold } from '@/stores/wallStore'
import type { SeatedVolumeGroup } from '../utils/seatedHolds'

interface SeatedHolds3DProps {
  groups: SeatedVolumeGroup[]
  renderHold: (hold: Hold) => ReactNode
}

/**
 * Holds bolted to volume facets, each drawn in its facet's frame under its
 * volume's pose on the panel, so a hold's own (u, v) and turn work there the
 * way they do on a panel (ADR-018)
 */
export function SeatedHolds3D({ groups, renderHold }: SeatedHolds3DProps) {
  return groups.map((group) => (
    <group key={group.volumeId} position={group.position} rotation-z={group.rotationZ}>
      {group.facets.map((facet) => (
        <group key={facet.index} position={facet.frame.origin} quaternion={facet.frame.quaternion}>
          {facet.holds.map(renderHold)}
        </group>
      ))}
    </group>
  ))
}
