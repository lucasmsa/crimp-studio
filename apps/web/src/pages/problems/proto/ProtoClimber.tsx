import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import type { BetaStep, GenHold, ProblemHold } from '@crimp-studio/route-gen'
import { getToonGradientMap } from '@/lib/three/toon'
import { figureFor } from './climberPose'
import { LOOK_OPACITY, partsOf, type Look } from './figureParts'

const INK = '#183F57', CM = 0.01
declare global { interface Window { __fig?: { look: Look | 'none'; step: number }; __steps?: unknown } }

export function ProtoClimber({ steps, holds }: { steps: BetaStep[]; holds: ReadonlyMap<string, GenHold>; problem: ProblemHold[] }) {
  const [fig, setFig] = useState(() => window.__fig ?? { look: 'none' as const, step: 3 })
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    window.__steps = steps.map((s) => ({ limb: s.limb, to: typeof s.to === 'string' ? s.to : s.to.type, y: typeof s.to === 'string' ? null : Math.round(s.to.position[1]), dynamic: s.dynamic, LF: typeof s.stance.LF === 'string' ? s.stance.LF : 'on', RF: typeof s.stance.RF === 'string' ? s.stance.RF : 'on' }))
    const on = () => setFig({ ...window.__fig! })
    window.addEventListener('fig', on)
    return () => window.removeEventListener('fig', on)
  }, [steps])
  const group = useMemo(() => {
    const g = new THREE.Group()
    if (fig.look === 'none' || !steps[fig.step]) return g
    const next = steps.slice(fig.step + 1).find((s) => s.limb.endsWith('H'))?.to as GenHold | undefined
    const target = next ? holds.get(next.id) ?? next : null
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, matrix: THREE.Matrix4, order: number, cast = false) => {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.matrixAutoUpdate = false; mesh.matrix.copy(matrix); mesh.renderOrder = order; mesh.castShadow = cast; mesh.frustumCulled = false
      g.add(mesh)
    }
    if (target) {
      const m = new THREE.Matrix4().setPosition(target.position[0], target.position[1], target.position[2] + 3)
      add(new THREE.TorusGeometry(15, 2.4, 12, 48), new THREE.MeshBasicMaterial({ color: INK }), m, 0)
      add(new THREE.TorusGeometry(15, 1.5, 12, 48), new THREE.MeshBasicMaterial({ color: '#FFB6C1' }), m.clone().setPosition(target.position[0], target.position[1], target.position[2] + 4.5), 0)
    }
    for (const part of partsOf(figureFor(steps[fig.step].stance, target), fig.look)) {
      const opacity = part.opacity ?? LOOK_OPACITY[fig.look]
      const geometry = part.shape(0)
      geometry.computeVertexNormals()
      /* Depth first, colour second: overlapping parts then blend with the wall once, not with each other */
      add(geometry, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, transparent: true }), part.matrix, 100, fig.look !== 'd')
      add(geometry, new THREE.MeshToonMaterial({ color: part.color, gradientMap: getToonGradientMap(), transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }), part.matrix, 101)
      if (fig.look !== 'd' || opacity === 1) add(part.shape(1.1), new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 40 }), part.matrix, 102)
    }
    g.scale.setScalar(CM)
    return g
  }, [fig, steps, holds])
  useEffect(() => { invalidate(); requestAnimationFrame(() => invalidate()) }, [group, invalidate])
  return <primitive object={group} />
}
