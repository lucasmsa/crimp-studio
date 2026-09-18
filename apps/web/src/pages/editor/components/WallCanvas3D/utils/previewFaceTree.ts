import type { FaceTree, PanelShape } from '@crimp-studio/wall-geometry'

/** Preview geometry is derived without changing the saved structural tree. */
export function previewFaceTree(
  tree: FaceTree,
  preview: { faceId: string; shape: PanelShape } | null,
): FaceTree {
  if (!preview || !tree.byId[preview.faceId]) return tree
  return {
    ...tree,
    byId: {
      ...tree.byId,
      [preview.faceId]: { ...tree.byId[preview.faceId], shape: preview.shape },
    },
  }
}
