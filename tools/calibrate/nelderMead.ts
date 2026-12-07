/**
 * Nelder-Mead simplex minimisation: no gradients, which suits a grade model with a
 * max and a softmax in it. Standard coefficients (reflect 1, expand 2, contract 0.5,
 * shrink 0.5).
 */
export function nelderMead(f: (x: number[]) => number, start: number[], { iterations = 300, step = 0.25 } = {}): number[] {
  const n = start.length
  let simplex = [start, ...start.map((_, i) => start.map((value, j) => (i === j ? value * (1 + step) || step : value)))]
    .map((point) => ({ point, value: f(point) }))

  for (let iteration = 0; iteration < iterations; iteration++) {
    simplex.sort((a, b) => a.value - b.value)
    const best = simplex[0]
    const worst = simplex[n]
    const centroid = start.map((_, j) => simplex.slice(0, n).reduce((sum, vertex) => sum + vertex.point[j], 0) / n)
    const along = (t: number) => centroid.map((value, j) => value + t * (worst.point[j] - value))

    const reflected = along(-1)
    const reflectedValue = f(reflected)
    if (reflectedValue < best.value) {
      const expanded = along(-2)
      const expandedValue = f(expanded)
      simplex[n] = expandedValue < reflectedValue ? { point: expanded, value: expandedValue } : { point: reflected, value: reflectedValue }
    } else if (reflectedValue < simplex[n - 1].value) {
      simplex[n] = { point: reflected, value: reflectedValue }
    } else {
      const contracted = along(0.5)
      const contractedValue = f(contracted)
      if (contractedValue < worst.value) simplex[n] = { point: contracted, value: contractedValue }
      else simplex = simplex.map((vertex, i) => (i === 0 ? vertex : { point: vertex.point.map((value, j) => best.point[j] + 0.5 * (value - best.point[j])), value: 0 }))
        .map((vertex, i) => (i === 0 ? vertex : { ...vertex, value: f(vertex.point) }))
    }
  }
  return simplex.sort((a, b) => a.value - b.value)[0].point
}
