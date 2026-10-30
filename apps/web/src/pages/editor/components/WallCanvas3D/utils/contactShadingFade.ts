/** How strong the contact shading is `elapsedMs` into its fade-in: eased out, settling on `full` */
export function contactShadingIntensity(elapsedMs: number, fadeMs: number, full: number): number {
  if (elapsedMs >= fadeMs) return full
  const t = Math.max(0, elapsedMs) / fadeMs
  return full * (1 - (1 - t) ** 3)
}
