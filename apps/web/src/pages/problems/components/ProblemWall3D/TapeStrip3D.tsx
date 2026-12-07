import { useTranslation } from 'react-i18next'
import type { TapeStrip } from '../../utils/problemMarks'
import { useTapeTexture } from '../../hooks/useTapeTexture'

export function TapeStrip3D({ strip }: { strip: TapeStrip }) {
  const { t } = useTranslation()
  const texture = useTapeTexture(strip.lengthM, strip.widthM, strip.label, strip.label ? t(`problems.tape.${strip.label}`) : '')

  return (
    <mesh position={strip.position} quaternion={strip.quaternion} raycast={() => null} renderOrder={2}>
      <planeGeometry args={[strip.lengthM, strip.widthM]} />
      {/* Unlit, like paper under gym lights: the tape reads the same on every panel angle */}
      <meshBasicMaterial map={texture} transparent toneMapped={false} depthWrite={false} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
    </mesh>
  )
}
