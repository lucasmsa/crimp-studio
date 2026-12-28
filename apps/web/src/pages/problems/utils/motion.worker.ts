import type { Beta, Climber, HoldShapes, Motion } from '@crimp-studio/route-gen'
import { planClimb } from './planClimb'

export interface MotionRequest {
  beta: Beta
  climber: Climber
  shapes: HoldShapes
}
export type MotionReply = Motion

/* Planning takes long enough to drop frames, about a second */
self.onmessage = ({ data }: MessageEvent<MotionRequest>) => {
  self.postMessage(planClimb(data.beta, data.climber, data.shapes) satisfies MotionReply)
}
