import { handleFaceStyle, handleHitStyle } from '../config/resizeHandleConfig'
import { useResizeHandles } from '../hooks/useResizeHandles'
import { HANDLE_CORNERS } from '../utils/resizeHandles'

/** The corner handles that resize one selected hold, over the canvas (ADR-019); + and - do the same from the keyboard */
export function ResizeHandles() {
  const { shows, active, refFor, handlersFor } = useResizeHandles()
  if (!shows) return null

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10">
      {HANDLE_CORNERS.map((corner) => (
        <div
          key={corner}
          ref={refFor(corner)}
          data-testid={`resize-handle-${corner}`}
          className="pointer-events-auto absolute left-0 top-0 flex items-center justify-center"
          style={{ ...handleHitStyle(corner), visibility: 'hidden' }}
          {...handlersFor(corner)}
        >
          <span style={handleFaceStyle(active === corner)} />
        </div>
      ))}
    </div>
  )
}
