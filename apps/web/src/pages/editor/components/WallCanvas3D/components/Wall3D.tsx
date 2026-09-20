import type { HoldSelectionRectangle } from '../hooks/useHoldBoxSelection'
import { WallFace3D } from './WallFace3D'
import { SelectionAnchorProbe } from './SelectionAnchorProbe'
import { SeamAngleProbe } from './SeamAngleProbe'
import { useWallSceneState } from '../hooks/useWallSceneState'

interface Wall3DProps {
  onSelectionRectangleChange: (rectangle: HoldSelectionRectangle | null) => void
  onDragStateChange: (isDragging: boolean) => void
}

export function Wall3D({ onDragStateChange, onSelectionRectangleChange }: Wall3DProps) {
  const { panels, centering } = useWallSceneState(onDragStateChange, onSelectionRectangleChange)

  return (
    <group position={centering}>
      {panels.map((panel) => <WallFace3D key={panel.face.id} {...panel} />)}
      <SelectionAnchorProbe />
      <SeamAngleProbe />
    </group>
  )
}
