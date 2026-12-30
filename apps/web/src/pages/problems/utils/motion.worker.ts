import type { Beta, Climber, GenPanel, HoldShapes, Motion } from '@crimp-studio/route-gen'
import { planClimb } from './planClimb'

export interface MotionRequest {
  beta: Beta
  climber: Climber
  shapes: HoldShapes
  /** The wall's sheets, for the body to keep off */
  panels: GenPanel[]
}
export type MotionReply = Motion

/* Planning takes long enough to drop frames, about a second */
self.onmessage = ({ data }: MessageEvent<MotionRequest>) => {
  self.postMessage(planClimb(data.beta, data.climber, data.shapes, data.panels) satisfies MotionReply)
}
