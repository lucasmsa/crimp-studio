import type { Beta, HoldShape, HoldShapes } from '@crimp-studio/route-gen'
import { computeFaceTransforms } from '@crimp-studio/wall-geometry'
import type { Hold, Wall } from '@/stores/wallStore'
import { holdFramesOn } from '@/pages/editor/components/WallCanvas3D/utils/holdFrames'
import { holdShapeOf } from './holdShapes'

/**
 * The real shapes of the holds a beta touches, bolted where the wall has them;
 * `ghosts` are the ones a fresh problem would add. A hold whose model does not
 * load is left out, and the climber holds it at a fixed distance off the wall.
 */
export async function climbShapes(beta: Beta, wall: Pick<Wall, 'faces' | 'holds'>, ghosts: readonly Hold[]): Promise<HoldShapes> {
  const touched = new Set([beta.start, ...beta.steps.map(({ stance }) => stance)].flatMap((stance) => Object.values(stance)).flatMap((contact) => typeof contact === 'string' ? [] : [contact.id]))
  const drawn = [...wall.holds, ...ghosts], frameOf = holdFramesOn(drawn, computeFaceTransforms(wall.faces))
  const found = await Promise.allSettled(drawn.filter(({ id }) => touched.has(id)).map(async (hold): Promise<[string, HoldShape | null]> => {
    const frame = frameOf(hold)
    return [hold.id, frame ? await holdShapeOf(hold, frame) : null]
  }))
  return Object.fromEntries(found.flatMap((result) => result.status === 'fulfilled' && result.value[1] ? [[result.value[0], result.value[1]]] : []))
}
