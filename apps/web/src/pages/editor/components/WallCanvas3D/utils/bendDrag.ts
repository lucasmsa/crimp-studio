import { BEND_DEGREES_PER_PIXEL } from '../constants/editor3d'

/** The press anchors the gesture, so crossing the tap threshold cannot reset its angle. */
export interface BendDrag {
  faceId: string
  initialAngle: number
  initialClientY: number
}

export function beginBendDrag(
  faceId: string,
  initialAngle: number,
  initialClientY: number,
): BendDrag {
  return { faceId, initialAngle, initialClientY }
}

/** Up increases overhang; camera position and panel orientation never change the gesture. */
export function bendDragAngle(drag: BendDrag, clientY: number): number {
  return drag.initialAngle + (drag.initialClientY - clientY) * BEND_DEGREES_PER_PIXEL
}
