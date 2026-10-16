/** How the landing shoe moves, and how it holds still under reduced motion */
export function getSceneMotionConfig({ reduced }: { reduced: boolean }) {
  return reduced
    ? { float: { speed: 0, rotationIntensity: 0, floatIntensity: 0 }, autoRotate: false }
    : { float: { speed: 1.5, rotationIntensity: 0.5, floatIntensity: 0.5 }, autoRotate: true }
}
