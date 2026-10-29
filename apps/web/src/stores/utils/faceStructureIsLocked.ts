import type { FaceTree } from '@crimp-studio/wall-geometry'
import { panelShapeIsActive } from '@crimp-studio/wall-geometry'

/** Structural edits must not change the edge identities of a shaped branch. */
export function faceStructureIsLocked(tree: FaceTree, faceId: string): boolean {
  return branchIsLocked(tree, faceId, false)
}

/** A flattened shape can bend again; cached side paint is not moving plywood. */
export function faceBendIsLocked(tree: FaceTree, faceId: string): boolean {
  return branchIsLocked(tree, faceId, true)
}

function branchIsLocked(tree: FaceTree, faceId: string, bend: boolean): boolean {
  const hasShape = (id: string) => {
    const shape = tree.byId[id]?.shape
    return Boolean(shape && (!bend || panelShapeIsActive(shape)))
  }
  const face = tree.byId[faceId]
  if (!face) return true
  let ancestor = face
  while (ancestor) {
    if (hasShape(ancestor.id)) return true
    if (!ancestor.parentId) break
    ancestor = tree.byId[ancestor.parentId]
  }
  const pending = [...face.childIds]
  while (pending.length) {
    const child = tree.byId[pending.pop()!]
    if (!child || hasShape(child.id)) return true
    pending.push(...child.childIds)
  }
  return false
}
