import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useSpring } from '@react-spring/three'
import { hingeSegment } from '@crimp-studio/wall-geometry'
import type { WallFace } from '@crimp-studio/wall-geometry'
import { colors } from '@/lib/colors'
import { getToonGradientMap } from '@/lib/three/toon'
import { createOutlineGeometry } from '@/lib/three/outline'
import { useSceneRoom } from './useSceneRoom'
import { SCENE_STYLE, toonConfig } from '../config/sceneStyleConfig'
import { DURATION, EASING } from '@/lib/motion'
import { getBlurredPlywoodTexture, getPlywoodTexture } from '../utils/wallTexture'
import { applyFaceUvTransform, PLYWOOD_UV } from '../utils/faceUv'
import { panelGeometry, panelShape } from '../utils/panelGeometry'

const DIM_AMOUNT = 0.45
const DOOM_AMOUNT = 0.5
const INK = new THREE.Color(colors.scene.outline)
const BRIGHT = new THREE.Color(colors.wall.surface)

export function useWallFaceAppearance(
  face: WallFace, isDimmed: boolean, isDoomed: boolean, cutAt: number | null, canBend: boolean, isSelected = false,
) {
  const room = useSceneRoom()

  /* Unfocused panels lose their detail rather than their colour: a soft
     surface reads as out of focus, and swapping a prebuilt texture costs
     nothing per frame the way a blur pass would */
  const texture = isDimmed ? getBlurredPlywoodTexture() : getPlywoodTexture()

  /* The slab carries metre-space UVs from its extrusion; the plywood tile is
     laid over them one tile per panel width, from this panel's own corner */
  const slab = useMemo(() => {
    const geometry = panelGeometry(face.outline)
    applyFaceUvTransform(geometry, PLYWOOD_UV)
    return geometry
  }, [face.outline])

  useEffect(() => () => slab.dispose(), [slab])

  const outlineShape = useMemo(() => panelShape(face.outline), [face.outline])

  const outlineGeometry = useMemo(() => {
    if (SCENE_STYLE !== 'toon') return null
    const source = panelGeometry(face.outline)
    const outline = createOutlineGeometry(source, toonConfig.wallOutline)
    source.dispose()
    return outline
  }, [face.outline])

  useEffect(() => () => outlineGeometry?.dispose(), [outlineGeometry])

  /* Focus reads by dimming the rest of the wall rather than by thickening this
     panel's rim: a hull stroke is geometry, so it juts out flat wherever the
     panel is seen edge-on, which is exactly where focus matters most. A panel a
     shape preview runs into turns red the same way */
  const surfaceColor = useMemo(() => {
    const color = new THREE.Color(face.color)
    if (isDoomed) return color.lerp(new THREE.Color(colors.error), DOOM_AMOUNT)
    return isDimmed ? color.lerp(new THREE.Color(room.bottom), DIM_AMOUNT) : color
  }, [face.color, isDimmed, isDoomed, room.bottom])

  const seam = canBend && face.parentId ? hingeSegment(face) : null

  /* A seam a blade just made flashes bright, then is ink like the others */
  const { glow } = useSpring({
    from: { glow: cutAt ? 1 : 0 },
    to: { glow: 0 },
    reset: true,
    /* Colour only, so it plays under reduced motion too: it says where the cut is */
    config: { duration: DURATION.emphasis, easing: EASING.standard },
  })
  const seamColor = glow.to((k) => `#${INK.clone().lerp(BRIGHT, k).getHexString()}`)

  const outlineColor = isSelected ? colors.scene.selection : colors.scene.outline

  return { outlineColor, texture, slab, outlineGeometry, outlineShape, surfaceColor, seam, seamColor, gradientMap: getToonGradientMap(toonConfig.gradientSteps) }
}
