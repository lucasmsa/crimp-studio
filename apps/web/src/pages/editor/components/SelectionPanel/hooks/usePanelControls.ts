import { useMemo } from 'react'
import type { MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { faceBendIsLocked, faceStructureIsLocked } from '@/stores/utils/faceStructureIsLocked'
import { useWallStore } from '@/stores/wallStore'
import {
  computeFaceTransforms,
  faceAngleIsClear,
  faceSteepness,
  resolveWallSurfaces,
  seamOrientation,
} from '@crimp-studio/wall-geometry'
import { canMergeIntoParent } from '../../WallCanvas3D/utils/faceCut'
import {
  clampFaceAngle,
  getAngleLimits,
  getFaceAnglePresets,
  speaksSteepness,
  stepFaceAngle,
} from '../../WallCanvas3D/config/faceAngleConfig'
import { getSeamLabelKey } from '../../WallCanvas3D/utils/panelSeam'
import { useUnavailableReason } from '../../../hooks/useUnavailableReason'
import { collisionPlacements } from '@/stores/utils/holdMounts'

/** Half degrees, because a bend stopped at contact lands between the whole ones */
const toHalfDegrees = (degrees: number) => Math.round(degrees * 2) / 2

/**
 * Everything the panel popover needs about the selected panel: the bend it is
 * set to and the steepness that produces, which seam the bend is about, why a
 * merge is refused, and its paint (ADR-010). Cutting is a drag on the wall,
 * not a button here (ADR-011).
 */
export function usePanelControls() {
  const { t } = useTranslation()
  const { explain } = useUnavailableReason('panel')
  const wall = useWallStore((state) => state.wall)
  const selectedFaceId = useWallStore((state) => state.selectedFaceId)
  const setFaceAngle = useWallStore((state) => state.setFaceAngle)
  const setFaceColor = useWallStore((state) => state.setFaceColor)
  const paintAllPanels = useWallStore((state) => state.paintAllPanels)
  const removeFace = useWallStore((state) => state.removeFace)

  const resolved = useMemo(() => resolveWallSurfaces(wall.faces), [wall.faces])
  const face = selectedFaceId ? resolved.byId[selectedFaceId] : null
  const owner = face ? wall.faces.byId[face.ownerId] : null
  const isFront = face?.kind === 'front'
  const canBend = Boolean(face && isFront && !faceBendIsLocked(wall.faces, face.id))

  const measured = useMemo(() => {
    if (!face) return { bend: 0, steepness: 0, parentSteepness: 0 }
    const transforms = computeFaceTransforms(wall.faces)
    return {
      bend: toHalfDegrees(face.angle),
      steepness: toHalfDegrees(faceSteepness(face.transform)),
      parentSteepness: face.parentId ? faceSteepness(transforms[face.parentId]) : 0,
    }
  }, [wall.faces, face])

  const orientation = owner ? seamOrientation(wall.faces, owner.id) : 'floor'
  const inSteepness = speaksSteepness(orientation)
  const limits = getAngleLimits(face?.parentId === null)

  /* On a level seam the control speaks in steepness from vertical, which is
     what the gym says; the bend that produces it is the steepness less the
     parent's own. On any other seam the bend is the number */
  const toBend = (value: number) =>
    inSteepness ? clampFaceAngle(value, limits) - measured.parentSteepness : clampFaceAngle(value, limits)
  const spoken = inSteepness ? measured.steepness : measured.bend

  /* A preset the wall cannot reach is offered greyed out, saying why when
     pressed, rather than as a button that quietly does something else (ADR-007) */
  const presets = getFaceAnglePresets(orientation).map((preset) => ({
    ...preset,
    selected: spoken === preset.angle,
    reachable:
      canBend &&
      preset.angle >= limits.min &&
      preset.angle <= limits.max &&
      faceAngleIsClear(wall.faces, collisionPlacements(wall.holds), face!.id, toBend(preset.angle)),
  })).map((preset) => {
    const title = preset.reachable ? undefined : t('editor.face.refusal.would-clip')
    return {
      ...preset,
      title,
      /* A preset can turn a panel edge-on to the shot, so the camera follows it */
      choose: () => {
        if (!face) return
        if (title) return explain(title)
        setFaceAngle(face.id, toBend(preset.angle))
        useWallStore.getState().requestCamera('aimAtPanel')
      },
    }
  })

  /* A piece that no longer spans the edge it hinges on would merge into an L,
     which is not a panel (ADR-010) */
  const canMerge = Boolean(isFront && face?.parentId) && !faceStructureIsLocked(wall.faces, face!.id) && canMergeIntoParent(wall.faces, face!.id)
  const removeReason = canMerge ? undefined : t('editor.face.refusal.not-one-panel')

  return {
    face,
    isFront,
    canBend,
    editFront: () => owner && useWallStore.getState().selectFace(owner.id),
    bend: measured.bend,
    steepness: measured.steepness,
    presets,
    /* One face owns one hinge, so the seam its angle drives is a readout and
       not a choice: the popover says which one is moving */
    seamLabelKey: getSeamLabelKey(orientation),
    canRemove: Boolean(isFront && face?.parentId),
    canMerge,
    removeReason,
    decreaseAngle: (event: MouseEvent<HTMLButtonElement>) =>
      face && setFaceAngle(face.id, toBend(stepFaceAngle(spoken, -1, event.shiftKey, limits))),
    increaseAngle: (event: MouseEvent<HTMLButtonElement>) =>
      face && setFaceAngle(face.id, toBend(stepFaceAngle(spoken, 1, event.shiftKey, limits))),
    setColor: (color: string) => face && setFaceColor(face.id, color),
    paintAll: () => face && paintAllPanels(face.color),
    remove: () => {
      if (!face) return
      if (removeReason) return explain(removeReason)
      removeFace(face.id)
    },
  }
}
