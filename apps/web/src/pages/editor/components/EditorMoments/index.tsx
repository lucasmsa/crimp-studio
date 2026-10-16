import { EditorEmptyWall } from './EditorEmptyWall'
import { EditorStamps } from './EditorStamps'

/**
 * The editor's Rive moments (ADR-016), loaded as one chunk when the editor
 * mounts. The runtime itself loads only once a moment actually shows.
 */
export default function EditorMoments() {
  return (
    <>
      <EditorEmptyWall />
      <EditorStamps />
    </>
  )
}
