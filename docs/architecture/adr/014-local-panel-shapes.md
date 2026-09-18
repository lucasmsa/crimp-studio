# ADR-014: Local panel shapes retain their structural anchors

## Status
Accepted; implemented.

## Context

A local prow or recess must leave the surrounding wall in place. Replacing a
structural face's outline or hinge frame would also move the children attached to
it. The selected front must retain its proportions as it tapers and tilts; the
connecting sides may be triangular panels, and holds may not cross those seams.

## Decision

Keep the hinge tree as the structural anchor. Store depth, taper and front tilt
on the owning face, and derive its front and connecting triangles through one
shared surface resolver. Rendering, picking, hold placement, collision, readouts
and saved-wall previews must use that resolver.

- Depth is signed distance along the original face normal. Taper scales its
  outline about the centroid. Tilt rotates the front about the horizontal axis
  of the original sheet, through the centroid.
- The front retains its owner ID. Each connecting triangle has a stable ID based
  on its owner, boundary edge and fixed diagonal. A hold's face ID identifies the
  resolved climbing surface; the surface separately identifies its structural owner.
- Hold coordinates remain distances in that surface's frame. Shrinking a surface
  must reject an edit that no longer contains the hold, without repositioning it.
- Side paint belongs to the shape's stable surface IDs. Generated sides accept
  paint and holds, but cannot be independently cut, bent or shaped.
- Cutting or merging a shaped section is unavailable in this increment. Flattening
  a section that carries side holds is rejected; removing those holds permits it.
  Flattening retains side paint for later extension and restores hinge bending,
  while structural cutting and merging remain locked by the stored shape recipe.
- Preview state is separate from the committed wall. An invalid candidate remains
  visible with its conflict; release rejects it. A valid release produces one
  history step. Escape, cancellation and interrupted gestures discard previews.
- Save only the shape recipe, paint and hold attachments. Do not save generated
  meshes, collision boxes or transient previews. Migrate older documents with
  ordinary front attachments intact.

## Consequences

Neighboring structural anchors stay fixed while the front moves. Stable triangle
identities keep paint and holds attached across edits. The extra side seams are
real boundaries: each hold must fit wholly on its own triangle.

All geometry consumers need the same resolved surfaces; using the structural
outline for collision or picking would disagree with the rendered wall. Existing
hinge contact exemptions cannot automatically apply to the generated surfaces.

Changing the front's outline to preserve quadrilateral sides was considered. The
chosen behavior preserves the front's proportions and accepts triangular sides.
