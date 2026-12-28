import { Suspense } from 'react'
import { OrbitControls } from '@react-three/drei'
import { EffectComposer, SMAA, Vignette } from '@react-three/postprocessing'
import { WallFace3D } from '@/pages/editor/components/WallCanvas3D/components/WallFace3D'
import { EditorLights } from '@/pages/editor/components/WallCanvas3D/components/EditorLights'
import { useProfileFraming } from '@/pages/editor/components/WallCanvas3D/hooks/useEditorCamera'
import { useDemandFrames } from '@/pages/editor/components/WallCanvas3D/hooks/useDemandFrames'
import { ORBIT_CONTROLS } from '@/pages/editor/components/WallCanvas3D/constants/editor3d'
import type { ShownProblem } from '../../hooks/useShownProblem'
import type { ClimberLook } from '../../config/climberConfig'
import { useProblemWallPanels } from '../../hooks/useProblemWallPanels'
import { useProblemMarks } from '../../hooks/useProblemMarks'
import { CruxArrow3D } from './CruxArrow3D'
import { TapeStrip3D } from './TapeStrip3D'
import type { Climb } from '../../hooks/useClimb'
import { Climber3D } from './Climber3D'

export function ProblemScene({ shown, climb, look }: { shown: ShownProblem | null; climb: Climb | null; look: ClimberLook }) {
  const target = useProfileFraming()
  useDemandFrames()
  const { panels, centering } = useProblemWallPanels(shown)
  const { strips, crux } = useProblemMarks(shown)
  const isOnTheWay = climb?.phase === 'climbing' || climb?.phase === 'paused'

  return (
    <>
      <EditorLights />

      <group position={centering}>
        {panels.map((panel) => <WallFace3D key={panel.face.id} {...panel} />)}
        {strips.map((strip, i) => <TapeStrip3D key={i} strip={strip} />)}
        {crux && !isOnTheWay && <CruxArrow3D arrow={crux} />}
        {/* Its own boundary: the wall stays up while the figure loads */}
        <Suspense fallback={null}>{climb && <Climber3D climb={climb} look={look} />}</Suspense>
      </group>

      {/* Look around, but the wall stays framed: no pan, the editor's angle and zoom limits */}
      <OrbitControls
        makeDefault
        target={target}
        enablePan={false}
        minPolarAngle={ORBIT_CONTROLS.MIN_POLAR_ANGLE}
        maxPolarAngle={ORBIT_CONTROLS.MAX_POLAR_ANGLE}
        minAzimuthAngle={ORBIT_CONTROLS.MIN_AZIMUTH_ANGLE}
        maxAzimuthAngle={ORBIT_CONTROLS.MAX_AZIMUTH_ANGLE}
        minDistance={ORBIT_CONTROLS.MIN_DISTANCE}
        maxDistance={ORBIT_CONTROLS.MAX_DISTANCE}
      />

      <EffectComposer multisampling={8}>
        <SMAA />
        <Vignette eskil={false} offset={0.1} darkness={0.4} />
      </EffectComposer>
    </>
  )
}
