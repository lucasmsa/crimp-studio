import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { hingeSegment } from '@crimp-studio/wall-geometry'
import type { WallFace } from '@crimp-studio/wall-geometry'
import { colors } from '@/lib/colors'
import { getToonGradientMap } from '@/lib/three/toon'
import { createOutlineGeometry } from '@/lib/three/outline'
import { useSceneRoom } from './useSceneRoom'
import { useSeamFlash } from './useSeamFlash'
import { KIT_BOARD_THICKNESS, SCENE_STYLE, toonConfig } from '../config/sceneStyleConfig'
import type { BoardRole } from '../utils/kitBoard'
import { getBlurredPlywoodTexture, getPlywoodTexture } from '../utils/wallTexture'
import { applyFaceUvTransform, PLYWOOD_UV } from '../utils/faceUv'
import { panelGeometry, panelShape } from '../utils/panelGeometry'

const DIM_AMOUNT = 0.45
const DOOM_AMOUNT = 0.5

export function useWallFaceAppearance(
  face: WallFace, isDimmed: boolean, isDoomed: boolean, cutAt: number | null, canBend: boolean, isSelected = false,
  board: BoardRole = null, isInTheWay = false,
) {
  /* A box's parts are boards; the wall's panels stand for sheet and frame together */
  const thickness = board ? KIT_BOARD_THICKNESS : undefined
  const room = useSceneRoom()

  /* Unfocused panels lose their detail rather than their colour: a soft
     surface reads as out of focus, and swapping a prebuilt texture costs
     nothing per frame the way a blur pass would */
  const texture = isDimmed ? getBlurredPlywoodTexture() : getPlywoodTexture()

  /* The slab carries metre-space UVs from its extrusion; the plywood tile is
     laid over them one tile per panel width, from this panel's own corner */
  const slab = useMemo(() => {
    const geometry = panelGeometry(face.outline, thickness)
    applyFaceUvTransform(geometry, PLYWOOD_UV)
    return geometry
  }, [face.outline, thickness])

  useEffect(() => () => slab.dispose(), [slab])

  const outlineShape = useMemo(() => panelShape(face.outline), [face.outline])

  const outlineGeometry = useMemo(() => {
    if (SCENE_STYLE !== 'toon') return null
    const source = panelGeometry(face.outline, thickness)
    const outline = createOutlineGeometry(source, toonConfig.wallOutline)
    source.dispose()
    return outline
  }, [face.outline, thickness])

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

  /* A refused blade seam shows the hinge it would split even where bending is
     locked, since that stretch of edge is what the seam has to miss */
  const seam = (canBend || isInTheWay) && face.parentId ? hingeSegment(face) : null

  const { seamColor: flashColor } = useSeamFlash(cutAt)
  const seamColor = isInTheWay ? colors.error : flashColor

  const outlineColor = isSelected ? colors.scene.selection : colors.scene.outline

  /* A square side lies in the plane of its neighbour's cut edge, so it is drawn in front of it */
  const drawsOverNeighbour = board === 'side'

  return { outlineColor, texture, slab, outlineGeometry, outlineShape, surfaceColor, seam, seamColor, drawsOverNeighbour, gradientMap: getToonGradientMap(toonConfig.gradientSteps) }
}
