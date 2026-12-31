import { WALL_DOCUMENT_VERSION, type WallDocument } from '@/lib/walls/document'

const HALF_CM = 125, HEIGHT_CM = 450, COLOR = '#F6F4F0'

/** Two narrow panels that meet in an upright corner, with no holds: 35 turns the right one toward the climber, -35 away */
export function cornerWall(id: string, turnDeg: number): WallDocument {
  const panel = { color: COLOR, childIds: [] as string[] }
  return {
    version: WALL_DOCUMENT_VERSION, id, name: turnDeg > 0 ? 'Inside corner' : 'Outside corner', savedAt: new Date().toISOString(),
    wall: {
      width: 2 * HALF_CM, height: HEIGHT_CM, holds: [], problems: [],
      faces: {
        rootId: 'left',
        byId: {
          left: { ...panel, id: 'left', parentId: null, seamEdge: null, outline: [[0, 0], [HALF_CM, 0], [HALF_CM, HEIGHT_CM], [0, HEIGHT_CM]], angle: 0, childIds: ['right'] },
          right: { ...panel, id: 'right', parentId: 'left', seamEdge: 1, outline: [[0, 0], [HEIGHT_CM, 0], [HEIGHT_CM, HALF_CM], [0, HALF_CM]], angle: turnDeg },
        },
      },
    },
  }
}
