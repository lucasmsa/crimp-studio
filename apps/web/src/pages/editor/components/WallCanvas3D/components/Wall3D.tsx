import { WallFace3D } from './WallFace3D'
import { SelectionAnchorProbe } from './SelectionAnchorProbe'
import { SeamAngleProbe } from './SeamAngleProbe'
import { WallSideProbe } from './WallSideProbe'
import { EmptyWallTouchCue } from './EmptyWallTouchCue'
import { useWallSceneState } from '../hooks/useWallSceneState'

interface Wall3DProps {
  onDragStateChange: (isDragging: boolean) => void
}

export function Wall3D({ onDragStateChange }: Wall3DProps) {
  const { panels, centering, wallRef } = useWallSceneState(onDragStateChange)

  return (
    <group ref={wallRef} position={centering}>
      {panels.map((panel) => <WallFace3D key={panel.face.id} {...panel} />)}
      <SelectionAnchorProbe />
      <SeamAngleProbe />
      <WallSideProbe />
      <EmptyWallTouchCue wallRef={wallRef} />
    </group>
  )
}
