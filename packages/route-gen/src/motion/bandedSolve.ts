/**
 * Solves A x = b for a symmetric positive definite A that is zero further than
 * `band` from its diagonal, by Cholesky. `lower[i * (band + 1) + band - (i - j)]`
 * holds A[i][j] for j up to i. Overwrites `lower` with the factor and `b` with x;
 * false when A is not positive definite.
 */
export function bandedSolve(lower: Float64Array, b: Float64Array, band: number): boolean {
  const n = b.length, width = band + 1
  for (let i = 0; i < n; i++) {
    const first = Math.max(0, i - band), rowI = i * width + band - i
    for (let j = first; j <= i; j++) {
      const rowJ = j * width + band - j
      let sum = lower[rowI + j]
      for (let k = Math.max(first, j - band); k < j; k++) sum -= lower[rowI + k] * lower[rowJ + k]
      if (j < i) lower[rowI + j] = sum / lower[rowJ + j]
      else if (sum <= 0) return false
      else lower[rowI + i] = Math.sqrt(sum)
    }
  }
  for (let i = 0; i < n; i++) {
    const row = i * width + band - i
    let sum = b[i]
    for (let k = Math.max(0, i - band); k < i; k++) sum -= lower[row + k] * b[k]
    b[i] = sum / lower[row + i]
  }
  for (let i = n - 1; i >= 0; i--) {
    let sum = b[i]
    for (let k = i + 1; k <= Math.min(n - 1, i + band); k++) sum -= lower[k * width + band - k + i] * b[k]
    b[i] = sum / lower[i * width + band]
  }
  return true
}
