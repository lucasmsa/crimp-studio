import * as THREE from 'three'
import { Canvas } from '@react-three/fiber'
import { Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { CAMERA } from '@/pages/editor/components/WallCanvas3D/constants/editor3d'
import { useSceneRoom } from '@/pages/editor/components/WallCanvas3D/hooks/useSceneRoom'
import type { ShownProblem } from '../../hooks/useShownProblem'
import { useClimb } from '../../hooks/useClimb'
import { useClimberLook } from '../../hooks/useClimberLook'
import { useClimbMotion } from '../../hooks/useClimbMotion'
import { useClimbRows } from '../../hooks/useClimbRows'
import { ClimbControls } from './ClimbControls'
import { ClimberPicker } from './ClimberPicker'
import { ClimbLadder } from './ClimbLadder'
import { ProblemScene } from './ProblemScene'

/** The wall, read-only, with the shown problem lit and taped, a climber to play its beta and the moves beside it. Same canvas setup as the editor's (see WallCanvas3D) */
export default function ProblemWall3D({ shown }: { shown: ShownProblem | null }) {
  const { t } = useTranslation()
  const room = useSceneRoom()
  const motion = useClimbMotion(shown)
  const rows = useClimbRows(shown, motion)
  const climb = useClimb(motion, rows)
  const { look, pick } = useClimberLook()

  return (
    <div className="flex flex-col gap-3 md:h-full md:flex-row">
      <div className="relative h-[60svh] min-w-0 md:h-full md:flex-1">
        <div
          className="relative h-full w-full cursor-default overflow-hidden rounded-lg border-2 border-border"
          style={{ backgroundImage: `linear-gradient(to bottom, ${room.top}, ${room.bottom})` }}
          role="img"
          aria-label={shown ? t('problems.wall.label', { name: shown.name }) : t('problems.wall.empty')}
          data-testid="problem-wall"
        >
          <Canvas
            camera={{ fov: CAMERA.FOV, near: CAMERA.NEAR, far: CAMERA.FAR, position: [0, 0, CAMERA.INITIAL_DISTANCE] }}
            shadows={{ type: THREE.PCFShadowMap }}
            gl={{ antialias: true, toneMapping: THREE.NoToneMapping }}
            frameloop="demand"
          >
            <Suspense fallback={null}>
              <ProblemScene shown={shown} climb={climb} look={look} />
            </Suspense>
          </Canvas>
        </div>
        {climb && <ClimbControls climb={climb} />}
        {climb && <ClimberPicker look={look} onPick={pick} />}
      </div>
      {climb && <ClimbLadder rows={rows} current={climb.row} onRow={climb.playRow} />}
    </div>
  )
}
