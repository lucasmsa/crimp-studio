import { Suspense } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import type { Hold } from '@/stores/wallStore'
import type { HoldModelVariant } from '../config/holdModelConfig.generated'
import { FLAT_SHADED_TYPES } from '../utils/holdGeometry'
import { getModelVariant } from '../utils/holdModels'
import { useModelHoldGeometry, useProceduralHoldGeometry } from '../hooks/useHoldGeometry'
import { HoldMesh } from './HoldMesh'

interface Hold3DProps {
  hold: Hold
  meshRef?: React.Ref<import('three').Mesh>
  isSelected: boolean
  /** Its panel is not the focused one, so the hold steps back with it */
  isDimmed?: boolean
  isBlocking?: boolean
  isDeleting?: boolean
  /** Runs when the pop-off finishes, instead of removing the hold (see HoldMesh) */
  onLeft?: () => void
  isDraggingAny: React.RefObject<boolean>
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void
  /** Aims the placement glow while the pointer moves over the hold; true when a click would place on it */
  onAim?: (e: ThreeEvent<PointerEvent>) => boolean
  onAimEnd?: () => void
  /** For a volume: the holds bolted to it, drawn inside its springs (ADR-018) */
  riders?: React.ReactNode
  /** Drawn in this colour instead of its paint (see HoldMesh) */
  color?: string
  /** Not bolted on yet (see HoldMesh) */
  isGhost?: boolean
}

/**
 * Renders a hold as its GLB model when the hold has one (see tools/holds/).
 * Models are preloaded when the editor mounts (Fibre and Macro when a volume's
 * card opens), so the Suspense gap is only hit on a cold cache; nothing renders
 * during it (the procedural flash read as a bug).
 * Holds without a model variant (volume) render procedurally.
 */
export function Hold3D(props: Hold3DProps) {
  const model = getModelVariant(props.hold.type, props.hold.variant)

  if (!model) return <ProceduralHold3D {...props} />

  return (
    <Suspense fallback={null}>
      <ModelHold3D {...props} model={model} />
    </Suspense>
  )
}

function ProceduralHold3D(props: Hold3DProps) {
  const shapes = useProceduralHoldGeometry(props.hold)

  return (
    <HoldMesh {...props} shapes={shapes} flatShading={FLAT_SHADED_TYPES.has(props.hold.type)} />
  )
}

function ModelHold3D({ model, ...props }: Hold3DProps & { model: HoldModelVariant }) {
  const shapes = useModelHoldGeometry(props.hold, model)

  return <HoldMesh {...props} shapes={shapes} flatShading={false} />
}
