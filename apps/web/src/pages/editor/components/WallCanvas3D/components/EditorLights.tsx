import { colors } from '@/lib/colors'
import { SCENE_STYLE, wallLightConfig } from '../config/sceneStyleConfig'
import { useKeyLightFit } from '../hooks/useKeyLightFit'
import { KEY_LIGHT_POSITION } from '../utils/keyLightFit'

/**
 * Toon rig: one hard key + flat ambient. The cel bands come from the
 * gradient map, so fill lights would only wash the steps out.
 */
function ToonLights({ shadowHalfSpan }: { shadowHalfSpan: number }) {
  return (
    <>
      {/* This is what paints the wall. The key is raked well off the panel
         normal for the sake of hold shadows, so the front of the wall gets
         almost nothing from it and lands on whatever the fill gives: measured
         with a pure red panel, the front face came back flat red with no white
         in it at all. At 0.45 a #F6F4F0 panel rendered #AAA9A6, darker than the
         room behind it. The response is compressive, so this is high */}
      <ambientLight intensity={1.7} />

      {/* Hard key from above-right, raked well off the wall normal. A hold's
         shadow lands (x/z, y/z) per unit of its height, so a frontal key parks
         each shadow under its own hold: flat holds showed nothing, and sloped
         volumes (pyramids, whose sides lean inward) nothing at all since their
         projected apex stays inside the base. y/z must clear ~2 for those to
         read. normalBias stays small for the same reason: 8mm of normal offset
         erased the contact shadow on every flat hold.
         Frustum and map size are a pair: they set the texel size, and texels
         are what a hold's shadow edge is drawn with. Too wide a frustum and a
         10cm hold gets a staircase for an outline and speckles itself with
         acne; too narrow and a bent panel's shadow is clipped off mid-wall. */}
      <directionalLight
        position={KEY_LIGHT_POSITION}
        intensity={1.1}
        shadow-intensity={0.72}
        castShadow
        shadow-mapSize-width={8192}
        shadow-mapSize-height={8192}
        shadow-camera-left={-shadowHalfSpan}
        shadow-camera-right={shadowHalfSpan}
        shadow-camera-top={shadowHalfSpan}
        shadow-camera-bottom={-shadowHalfSpan}
        shadow-camera-near={0.1}
        shadow-camera-far={24}
        shadow-bias={-0.0003}
        shadow-normalBias={0.006}
      />
    </>
  )
}

/**
 * The editor's toon rig: the same raked key as ToonLights, aimed at the wall's
 * middle with its shadow box fitted around the whole wall (useKeyLightFit), so
 * a long chain keeps its shadows to the far end. shadow-radius spreads PCF's
 * samples, which is what softens the edges; the old rig set none and every
 * edge came out hard.
 *
 * Two-tone (ADR-022): the fill is cool from every side, a blue sky over a grey
 * floor, and the key is warm and stronger to match, so lit plywood still reads
 * as paint while shade and the far sides of a box go cool. Ink hatching in the
 * panel shader marks the shade (shadeHatchShader), so the key's own shadow can
 * stay lighter than the thumbnail rig's.
 */
function WallToonLights() {
  const keyLight = useKeyLightFit()
  const { key, ambient, sky, ground } = colors.scene.wallLight

  return (
    <>
      <ambientLight color={ambient} intensity={wallLightConfig.ambientIntensity} />
      <hemisphereLight args={[sky, ground, wallLightConfig.skyIntensity]} />
      <directionalLight
        ref={keyLight}
        color={key}
        intensity={wallLightConfig.keyIntensity}
        shadow-intensity={wallLightConfig.shadowIntensity}
        castShadow
        shadow-mapSize-width={8192}
        shadow-mapSize-height={8192}
        shadow-radius={6}
        shadow-bias={-0.0005}
        shadow-normalBias={0.006}
      />
    </>
  )
}

/**
 * Standard rig: three-point setup. Key with soft shadows, cool slate rim
 * for edge separation, warm low fill so the wall does not read flat.
 */
function StandardLights() {
  return (
    <>
      <ambientLight intensity={0.5} />
      <hemisphereLight args={[colors.scene.lighting.fill, colors.scene.lighting.ground, 0.35]} />

      <directionalLight
        position={[4, 12, 8]}
        intensity={1.3}
        color={colors.scene.lighting.fill}
        castShadow
        shadow-mapSize-width={4096}
        shadow-mapSize-height={4096}
        shadow-radius={3}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={7}
        shadow-camera-bottom={-7}
        shadow-camera-near={0.1}
        shadow-camera-far={20}
        shadow-bias={-0.0002}
        shadow-normalBias={0.008}
      />

      {/* Cool rim from behind-left separates holds from the wall */}
      <directionalLight position={[-6, 4, -3]} intensity={0.5} color={colors.scene.lighting.rim} />

      {/* Fill from the left to soften shadows */}
      <pointLight position={[-4, 2, 3]} intensity={0.3} color={colors.scene.lighting.fill} />

      {/* Warm accent from below, gives life to wall texture */}
      <pointLight position={[0, -2, 4]} intensity={0.15} color={colors.wall.warmLight} />
    </>
  )
}

interface EditorLightsProps {
  /** A fixed toon shadow frustum, half its span in metres, for a close-up of
      one hold so its shadow edge stays smooth. Without it the key fits the wall */
  shadowHalfSpan?: number
}

export function EditorLights({ shadowHalfSpan }: EditorLightsProps = {}) {
  if (SCENE_STYLE !== 'toon') return <StandardLights />
  return shadowHalfSpan === undefined ? <WallToonLights /> : <ToonLights shadowHalfSpan={shadowHalfSpan} />
}
