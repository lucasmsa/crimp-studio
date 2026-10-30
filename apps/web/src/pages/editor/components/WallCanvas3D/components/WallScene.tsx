import { useState, useCallback } from 'react'
import { OrbitControls } from '@react-three/drei'
import { EffectComposer, N8AO, SMAA, Vignette } from '@react-three/postprocessing'
import { colors } from '@/lib/colors'
import { contactShadingConfig } from '../config/sceneStyleConfig'
import { Wall3D } from './Wall3D'
import { EditorLights } from './EditorLights'
import { useEditorCamera } from '../hooks/useEditorCamera'
import { useEditorKeyboard } from '../hooks/useEditorKeyboard'
import { useBlockingHoldFlash } from '../hooks/useBlockingHoldFlash'
import { useDemandFrames } from '../hooks/useDemandFrames'
import { useHandPan } from '../hooks/useHandPan'
import { useContactShadingWhenStill } from '../hooks/useContactShadingWhenStill'
import { ORBIT_CONTROLS, ORBIT_MOUSE_BUTTONS } from '../constants/editor3d'

export function WallScene() {
  const [orbitEnabled, setOrbitEnabled] = useState(true)

  const wallCenter = useEditorCamera()
  useEditorKeyboard()
  useBlockingHoldFlash()
  useDemandFrames()
  useHandPan()
  const contactShading = useContactShadingWhenStill()

  const handleDragStateChange = useCallback((isDragging: boolean) => {
    setOrbitEnabled(!isDragging)
  }, [])

  return (
    <>
      <EditorLights />

      {/* The selected hold's action overlay rides its own face, inside Wall3D */}
      <Wall3D onDragStateChange={handleDragStateChange} />

      <OrbitControls
        makeDefault
        enabled={orbitEnabled}
        target={wallCenter}
        mouseButtons={ORBIT_MOUSE_BUTTONS}
        minPolarAngle={ORBIT_CONTROLS.MIN_POLAR_ANGLE}
        maxPolarAngle={ORBIT_CONTROLS.MAX_POLAR_ANGLE}
        minAzimuthAngle={ORBIT_CONTROLS.MIN_AZIMUTH_ANGLE}
        maxAzimuthAngle={ORBIT_CONTROLS.MAX_AZIMUTH_ANGLE}
        minDistance={ORBIT_CONTROLS.MIN_DISTANCE}
        maxDistance={ORBIT_CONTROLS.MAX_DISTANCE}
      />

      {/* multisampling: the composer bypasses canvas MSAA, so without it
          every edge in the editor renders aliased. SMAA on top keeps edges
          clean on dpr-1 displays where MSAA alone still shows steps */}
      <EffectComposer multisampling={8}>
        <N8AO ref={contactShading} {...contactShadingConfig} color={colors.scene.outline} />
        <SMAA />
        <Vignette eskil={false} offset={0.1} darkness={0.4} />
      </EffectComposer>
    </>
  )
}
