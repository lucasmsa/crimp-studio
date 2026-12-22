import * as THREE from 'three'
import type { Figure, Limb3, Side } from './climberPose'

export interface Part { shape: (grow: number) => THREE.BufferGeometry; matrix: THREE.Matrix4; color: string; opacity?: number }
export type Look = 'a' | 'b' | 'c' | 'd'
const UP = new THREE.Vector3(0, 1, 0)

const between = (a: THREE.Vector3, b: THREE.Vector3) => new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), new THREE.Vector3(1, 1, 1))
const at = (p: THREE.Vector3, basis?: THREE.Matrix4) => (basis ? basis.clone() : new THREE.Matrix4()).setPosition(p)

/** A tapered limb with round ends, radii ra at a and rb at b */
function limb(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, color: string, belly = 0): Part {
  const half = a.distanceTo(b) / 2
  return { color, matrix: between(a, b), shape: (g) => {
    const p: THREE.Vector2[] = []
    for (let i = 0; i <= 8; i++) { const t = -Math.PI / 2 + (i / 8) * (Math.PI / 2); p.push(new THREE.Vector2(Math.cos(t) * (ra + g), -half + Math.sin(t) * (ra + g))) }
    for (let i = 1; i < 10; i++) { const t = i / 10; p.push(new THREE.Vector2(ra + (rb - ra) * t + belly * Math.sin(Math.PI * Math.min(1, t * 1.25)) + g, -half + t * 2 * half)) }
    for (let i = 0; i <= 8; i++) { const t = (i / 8) * (Math.PI / 2); p.push(new THREE.Vector2(Math.max(0.001, Math.cos(t) * (rb + g)), half + Math.sin(t) * (rb + g))) }
    return new THREE.LatheGeometry(p, 24)
  } }
}
const ball = (p: THREE.Vector3, r: [number, number, number], color: string, basis?: THREE.Matrix4): Part =>
  ({ color, matrix: at(p, basis), shape: (g) => new THREE.SphereGeometry(1, 28, 20).scale(r[0] + g, r[1] + g, r[2] + g) })
/** A lathe silhouette from waist to neck, flattened front to back */
function trunk(f: Figure, basis: THREE.Matrix4, profile: [number, number][], flat: number, color: string): Part {
  return { color, matrix: at(f.pelvis, basis), shape: (g) => {
    const curve = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y)))
    const pts = curve.getPoints(28).map((p) => new THREE.Vector2(Math.max(0.001, p.x + (p.x > 0.5 ? g : 0)), p.y))
    pts[0].y -= g; pts.at(-1)!.y += g
    return new THREE.LatheGeometry(pts, 32).scale(1, 1, flat + g / 40)
  } }
}
/** A flat strip of tape between two points, its face to the viewer */
function strip(a: THREE.Vector3, b: THREE.Vector3, width: number, color: string, over = 4): Part {
  const y = b.clone().sub(a).normalize(), x = new THREE.Vector3().crossVectors(y, new THREE.Vector3(0, 0, 1)).normalize(), z = new THREE.Vector3().crossVectors(x, y)
  const length = a.distanceTo(b) + over * 2
  return { color, matrix: new THREE.Matrix4().makeBasis(x, y, z).setPosition(a.clone().lerp(b, 0.5)), shape: (g) => new THREE.BoxGeometry(width + 2 * g, length + 2 * g, 1.6 + 2 * g) }
}
const shoe = (leg: Limb3, color: string, size = 1): Part[] => {
  const heel = leg.end.clone().add(new THREE.Vector3(0, -3, 3))
  return [limb(heel, leg.tip, 4.6 * size, 3.4 * size, color)]
}
const mitt = (arm: Limb3, color: string, size = 1): Part[] => [limb(arm.end, arm.tip, 4.2 * size, 3.6 * size, color)]

export function partsOf(f: Figure, look: Look): Part[] {
  const forward = new THREE.Vector3().crossVectors(f.right, f.up).normalize()
  const basis = new THREE.Matrix4().makeBasis(f.right, f.up, forward)
  const sides: Side[] = ['L', 'R']
  const rel = (x: number, y: number, z: number) => f.pelvis.clone().addScaledVector(f.right, x).addScaledVector(f.up, y).addScaledVector(forward, z)

  if (look === 'a') {
    const body = '#A9CFE2', joint = '#214F6B'
    const tint: Record<Side, string> = { L: '#2F9BE0', R: '#F0708E' }
    return [
      trunk(f, basis, [[0, 20], [11, 21], [13, 27], [17, 40], [17.5, 48], [8, 54], [0, 55]], 0.62, body),
      ball(rel(0, 16, 0), [9, 7, 7], joint), ball(rel(0, 3, 0), [15, 10, 10], body, basis),
      limb(rel(0, 52, 0), f.head, 4.5, 4.5, joint), ball(f.head, [9.5, 12, 11], body, basis),
      ...sides.flatMap((s) => { const a = f.arms[s], l = f.legs[s]; return [
        ball(a.root, [6.4, 6.4, 6.4], joint), limb(a.root, a.mid, 5, 4.2, body), ball(a.mid, [4.7, 4.7, 4.7], joint), limb(a.mid, a.end, 4.3, 3.2, body), ...mitt(a, tint[s], 1.25),
        ball(l.root, [7.6, 7.6, 7.6], joint), limb(l.root, l.mid, 7.6, 5.4, body), ball(l.mid, [6, 6, 6], joint), limb(l.mid, l.end, 5.4, 3.6, body, 0.8), ...shoe(l, tint[s], 1.25)] }),
    ]
  }
  if (look === 'b') {
    const skin = '#C88D68', shirt = '#F3EEE2', shorts = '#214F6B', cap = '#F2C438', shoes = '#E77C93'
    return [
      trunk(f, basis, [[0, 2], [13, 3], [13.5, 14], [15, 28], [18, 41], [17, 48], [8, 54], [0, 55]], 0.6, shirt),
      trunk(f, basis, [[0, -9], [15, -8], [16.5, 0], [15, 9], [0, 10]], 0.72, shorts),
      limb(rel(0, 1, 13), rel(0, 9, 13), 6, 6.6, '#5FB08C'), ball(rel(0, 15, 13), [6.2, 2.2, 5.4], '#FFFFFF', basis),
      limb(rel(0, 51, 0), f.head, 5, 5, skin), ball(f.head, [10, 12.5, 11.5], skin, basis),
      ball(f.head.clone().addScaledVector(f.up, 3.5), [11, 11, 12.4], cap, basis), limb(f.head.clone().addScaledVector(f.up, -3).addScaledVector(f.right, -8), f.head.clone().addScaledVector(f.up, -3).addScaledVector(f.right, 8), 3.4, 3.4, cap),
      ...sides.flatMap((s) => { const a = f.arms[s], l = f.legs[s], hem = l.root.clone().lerp(l.mid, 0.86); return [
        ball(a.root, [6.6, 6.6, 6.6], skin), limb(a.root, a.mid, 6, 4.4, skin, 0.8), limb(a.mid, a.end, 4.6, 3.1, skin, 0.7), ...mitt(a, skin, 1.08),
        limb(l.root, hem, 9.6, 9.8, shorts), limb(l.mid, l.end, 5.8, 3.6, skin, 1.6), ball(l.mid, [5.9, 5.9, 5.9], skin), ...shoe(l, shoes, 1.15)] }),
    ]
  }
  if (look === 'c') {
    const tint: Record<Side, string> = { L: '#7FC4F0', R: '#F09AAE' }, tape = '#F3EEE2'
    return [
      strip(rel(0, 2, 0), rel(0, 50, 0), 13, tape, 3), strip(f.arms.L.root, f.arms.R.root, 9, tape, 5), strip(f.legs.L.root, f.legs.R.root, 9, tape, 5),
      { color: tape, matrix: at(f.head, basis), shape: (g) => new THREE.CylinderGeometry(11 + g, 11 + g, 1.8 + 2 * g, 36).rotateX(Math.PI / 2) },
      ...sides.flatMap((s) => { const a = f.arms[s], l = f.legs[s]; return [
        strip(a.root, a.mid, 7, tint[s]), strip(a.mid, a.end, 7, tint[s]), ball(a.end, [6, 6, 3], tint[s]),
        strip(l.root, l.mid, 8.5, tint[s]), strip(l.mid, l.end, 8.5, tint[s]), strip(l.end.clone().add(new THREE.Vector3(-5, -3, 1)), l.end.clone().add(new THREE.Vector3(5, -3, 1)), 8, tint[s], 3)] }),
    ]
  }
  const ghost = '#1B6FA8', solid = '#F3EEE2'
  return [
    ...[trunk(f, basis, [[0, -8], [14, -6], [15.5, 2], [13, 16], [15, 30], [18.5, 42], [16, 49], [7, 54], [0, 55]], 0.62, ghost),
      limb(rel(0, 50, 0), f.head, 5.4, 5, ghost), ball(f.head, [9.8, 12.4, 11], ghost, basis),
      ...sides.flatMap((s) => { const a = f.arms[s], l = f.legs[s]; return [
        limb(a.root, a.mid, 6.4, 4.6, ghost, 0.6), limb(a.mid, a.end, 4.6, 3.2, ghost, 0.6), limb(l.root, l.mid, 9.2, 6, ghost, 0.6), limb(l.mid, l.end, 6, 3.7, ghost, 1.4)] })].map((p) => ({ ...p, opacity: 0.6 })),
    ...sides.flatMap((s) => [...mitt(f.arms[s], solid, 1.12), ...shoe(f.legs[s], solid, 1.1)]).map((p) => ({ ...p, opacity: 1 })),
  ]
}
export const LOOK_OPACITY: Record<Look, number> = { a: 0.68, b: 0.74, c: 0.9, d: 0.42 }
export const LOOK_OUTLINE: Record<Look, boolean> = { a: true, b: true, c: true, d: true }
