import type { RiveMomentSpec, StampKind } from './moments'

const RIVE_DIR = `${import.meta.env.BASE_URL}rive/`

/**
 * The moments the app plays, built by design/rive (ADR-016). Imported only by
 * the lazily loaded moment components, so no page carries it up front.
 */
export const MOMENT_SPECS = {
  loading: { src: `${RIVE_DIR}loading.riv`, artboard: 'LoadingRope', stateMachine: 'Loading' },
  emptyWall: { src: `${RIVE_DIR}empty-wall.riv`, artboard: 'EmptyWallBoltWave', stateMachine: 'Empty' },
  emptyLibrary: { src: `${RIVE_DIR}empty-library.riv`, artboard: 'EmptyLibraryCards', stateMachine: 'Empty' },
} satisfies Record<string, RiveMomentSpec>

export const STAMP_SPECS: Record<StampKind, RiveMomentSpec> = {
  saved: { src: `${RIVE_DIR}stamp-saved.riv`, artboard: 'StampSavedTape', stateMachine: 'Stamp' },
  cut: { src: `${RIVE_DIR}stamp-cut.riv`, artboard: 'StampCutTape', stateMachine: 'Stamp' },
}
