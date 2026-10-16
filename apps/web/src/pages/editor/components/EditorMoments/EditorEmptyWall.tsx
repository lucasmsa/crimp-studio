import EmptyWallMoment from '@/components/rive/moments/EmptyWallMoment'
import { useEmptyWallMoment } from '@/hooks/rive/useEmptyWallMoment'
import { useEditorLoading } from '../../hooks/useEditorLoading'

/**
 * The T-nut wave over a wall with no holds, until the first one is placed.
 * Clicks pass straight through to the wall.
 */
export function EditorEmptyWall() {
  const { gone } = useEditorLoading()
  const visible = useEmptyWallMoment(gone)

  if (!visible) return null

  return (
    <div className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center" data-testid="editor-empty-wall">
      <div className="h-[220px] w-[320px] max-w-[80%]">
        <EmptyWallMoment />
      </div>
    </div>
  )
}
