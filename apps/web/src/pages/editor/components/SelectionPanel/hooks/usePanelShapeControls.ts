import { useEffect, useMemo, useRef } from 'react'
import type { ChangeEvent, KeyboardEvent, PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useWallStore } from '@/stores/wallStore'
import { PANEL_SHAPE_CONTROLS, SHAPE_EDIT_KEYS } from '../config/panelShapeControls'
import type { ShapeControlKey } from '../config/panelShapeControls'
import { shapeControlValue, shapeFromControl, shapeReadout, sideLeanOptions, withLean } from '../utils/panelShapeControls'
import { wallPlacements } from '@/stores/utils/holdMounts'

const FLAT = { depth: 0, tilt: 0 }

/** A range gesture only changes preview state until release or keyboard keyup. */
export function usePanelShapeControls(faceId: string) {
  const { t } = useTranslation()
  const wall = useWallStore((state) => state.wall)
  const preview = useWallStore((state) => state.shapePreview)
  const current = wall.faces.byId[faceId]?.shape ?? FLAT
  const active = preview?.faceId === faceId ? preview : null
  const shape = active?.shape ?? current

  /* Arrow keys commit on every keyup, so a focused run of them shares one
     gesture id and undoes as one step, the way one mouse drag does */
  const keyboardGesture = useRef<string | null>(null)
  const begin = (gestureId?: string) => {
    const state = useWallStore.getState()
    if (state.shapePreview?.faceId !== faceId) state.beginShape(faceId, gestureId)
  }
  const commit = () => useWallStore.getState().commitShape()
  const cancel = () => useWallStore.getState().cancelShape()
  const blur = () => {
    keyboardGesture.current = null
    cancel()
  }
  const pointerDown = (event: PointerEvent<HTMLInputElement>) => {
    begin()
    if (event.pointerId !== undefined) event.currentTarget.setPointerCapture?.(event.pointerId)
  }
  const change = (key: ShapeControlKey) => (event: ChangeEvent<HTMLInputElement>) => {
    begin()
    const state = useWallStore.getState()
    const value = event.currentTarget.valueAsNumber
    if (!Number.isFinite(value) || !state.shapePreview) return
    state.previewShape(shapeFromControl(state.shapePreview.shape, key, value))
  }
  const keyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      /* The first Escape drops an unfinished preview; with nothing to drop it
         closes the popover, as it does anywhere else in the editor */
      event.stopPropagation()
      if (useWallStore.getState().shapePreview) cancel()
      else useWallStore.getState().selectFace(null)
    } else if (SHAPE_EDIT_KEYS.has(event.key)) {
      keyboardGesture.current ??= `shape-keys:${crypto.randomUUID()}`
      begin(keyboardGesture.current)
    }
  }
  const keyUp = (event: KeyboardEvent<HTMLInputElement>) => {
    if (SHAPE_EDIT_KEYS.has(event.key)) commit()
  }

  useEffect(() => {
    const cancelOwnPreview = () => {
      const state = useWallStore.getState()
      if (state.shapePreview?.faceId === faceId) state.cancelShape()
    }
    window.addEventListener('blur', cancelOwnPreview)
    return () => {
      window.removeEventListener('blur', cancelOwnPreview)
      cancelOwnPreview()
    }
  }, [faceId])

  const needsDepth = shape.depth === 0
  const placements = wallPlacements(wall.holds)
  const leanOptions = useMemo(
    () => sideLeanOptions(wall.faces, placements, faceId, shape),
    [wall.faces, placements, faceId, shape],
  )
  /* A preset is one click, so it previews and commits at once: one undo step */
  const chooseLean = (lean: number) => {
    const state = useWallStore.getState()
    state.beginShape(faceId)
    state.previewShape(withLean(state.shapePreview?.shape ?? current, lean))
    state.commitShape()
  }
  const someLeanBlocked = !needsDepth && leanOptions.some((option) => !option.fits)

  const readoutOf = (key: ShapeControlKey) => {
    const readout = shapeReadout(key, shape)
    return t(readout.key, readout.values)
  }

  return {
    needsDepth,
    needsDepthHint: t('editor.shape.needsDepth'),
    controls: PANEL_SHAPE_CONTROLS.map((control) => ({
      ...control,
      value: shapeControlValue(shape, control.key),
      label: t(`editor.shape.${control.key}`),
      readout: readoutOf(control.key),
      'aria-valuetext': readoutOf(control.key),
      disabled: control.key !== 'depth' && needsDepth,
      'aria-describedby': describedBy(Boolean(active && !active.clear), control.key !== 'depth' && needsDepth),
      onChange: change(control.key),
      onPointerDown: pointerDown,
      onPointerUp: commit,
      onPointerCancel: cancel,
      onLostPointerCapture: cancel,
      onBlur: blur,
      onKeyDown: keyDown,
      onKeyUp: keyUp,
    })),
    sides: {
      label: t('editor.shape.sides'),
      options: leanOptions.map((option) => ({
        value: option.lean,
        label: option.lean === 0 ? t('editor.shape.sidesSquare') : t('editor.shape.sidesLean', { value: option.lean }),
        pressed: option.chosen,
        unavailable: needsDepth || !option.fits,
        onSelect: () => chooseLean(option.lean),
      })),
      blockedHint: someLeanBlocked ? t('editor.shape.sidesBlocked') : null,
      describedBy: sidesDescribedBy(needsDepth, someLeanBlocked),
    },
    invalid: Boolean(active && !active.clear),
    conflict: active && !active.clear ? t(`editor.shape.refusal.${active.reason}`, { defaultValue: t('editor.shape.refusal.overlap') }) : null,
  }
}

/** Disabled Sides buttons point at whatever explains them: a missing depth, or a lean that does not fit */
function sidesDescribedBy(waitingForDepth: boolean, someBlocked: boolean): string | undefined {
  if (waitingForDepth) return 'shape-needs-depth'
  return someBlocked ? 'shape-sides-blocked' : undefined
}

/** The conflict explains an invalid preview; the depth hint explains a control waiting for depth */
function describedBy(invalid: boolean, waitingForDepth: boolean): string | undefined {
  if (invalid) return 'shape-conflict'
  return waitingForDepth ? 'shape-needs-depth' : undefined
}
