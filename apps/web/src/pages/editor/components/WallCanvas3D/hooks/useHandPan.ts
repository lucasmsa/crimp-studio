import { useEffect } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { useHandPanStore } from '@/stores/handPan'
import { useWallStore } from '@/stores/wallStore'
import { gestureInProgress } from '@/stores/utils/gestureInProgress'
import { HAND_PAN_KEY, ORBIT_MOUSE_BUTTONS } from '../constants/editor3d'
import { PLACEMENT_GLOW } from '../config/placementGlowConfig'
import { activatesOnSpace, handPanActive, handPanCursor, leftButtonPans, type HandPanState } from '../utils/handPan'
import { ownsKeys } from '../utils/keyTargets'
import { placementGlowDriver } from './placementGlowDriver'

interface PannableControls {
  enabled: boolean
  mouseButtons: Partial<Record<'LEFT' | 'MIDDLE' | 'RIGHT', THREE.MOUSE>>
}

function pannable(controls: unknown): PannableControls | null {
  const candidate = controls as Partial<PannableControls> | null
  return candidate && typeof candidate.enabled === 'boolean' && candidate.mouseButtons ? candidate as PannableControls : null
}

/**
 * Space held, or the middle button, pans the camera like the hand in an image
 * editor. A separate listener set from useEditorKeyboard: the hand lives across
 * keyup, pointer and focus events and needs the canvas and the orbit controls,
 * where the shortcuts are one-shot keydowns on the selection.
 *
 * While the hand is out, R3F's raycast is switched off, so no hold, panel or
 * glow sees the pointer, and the orbit controls take the left button as a pan.
 */
export function useHandPan() {
  const { gl, get, setEvents } = useThree()

  useEffect(() => {
    const canvas = gl.domElement
    const { dispatch } = useHandPanStore.getState()
    let pressed = false

    const apply = (state: HandPanState, previous: HandPanState) => {
      const active = handPanActive(state)
      if (active !== handPanActive(previous)) {
        setEvents({ enabled: !active })
        if (active) placementGlowDriver.fadeTo(0, PLACEMENT_GLOW.fadeMs)
      }
      const cursor = handPanCursor(state)
      if (cursor) canvas.dataset.hand = cursor
      else delete canvas.dataset.hand
      const controls = pannable(get().controls)
      if (controls) {
        controls.mouseButtons = {
          ...controls.mouseButtons,
          LEFT: leftButtonPans(state) ? THREE.MOUSE.PAN : ORBIT_MOUSE_BUTTONS.LEFT,
        }
      }
    }

    const busy = () =>
      pressed ||
      pannable(get().controls)?.enabled === false ||
      gestureInProgress(useWallStore.getState())

    const keyDown = (event: KeyboardEvent) => {
      if (event.code !== HAND_PAN_KEY || ownsKeys(event.target)) return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      dispatch({ kind: 'spaceDown', busy: busy() })
      /* Space would scroll the page; a focused button keeps its press so a tap still clicks it */
      if (useHandPanStore.getState().space && !activatesOnSpace(event.target)) event.preventDefault()
    }
    const keyUp = (event: KeyboardEvent) => {
      if (event.code !== HAND_PAN_KEY) return
      const { space, panned } = useHandPanStore.getState()
      if (!space) return
      dispatch({ kind: 'spaceUp' })
      if (panned) event.preventDefault()
    }
    const pointerDown = (event: PointerEvent) => {
      pressed = true
      if (event.target !== canvas) return
      dispatch({ kind: 'pointerDown', button: event.button })
      /* Keeps the browser's middle-click autoscroll from starting over the wall */
      if (useHandPanStore.getState().drag === 'middle') event.preventDefault()
    }
    const pointerUp = () => {
      pressed = false
      dispatch({ kind: 'pointerUp' })
    }
    const blur = () => {
      pressed = false
      dispatch({ kind: 'blur' })
    }

    const unsubscribe = useHandPanStore.subscribe(apply)
    window.addEventListener('keydown', keyDown)
    window.addEventListener('keyup', keyUp)
    window.addEventListener('pointerdown', pointerDown, true)
    window.addEventListener('pointerup', pointerUp, true)
    window.addEventListener('pointercancel', pointerUp, true)
    window.addEventListener('blur', blur)
    return () => {
      dispatch({ kind: 'blur' })
      unsubscribe()
      window.removeEventListener('keydown', keyDown)
      window.removeEventListener('keyup', keyUp)
      window.removeEventListener('pointerdown', pointerDown, true)
      window.removeEventListener('pointerup', pointerUp, true)
      window.removeEventListener('pointercancel', pointerUp, true)
      window.removeEventListener('blur', blur)
    }
  }, [gl, get, setEvents])
}
