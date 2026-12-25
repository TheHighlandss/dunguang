// Monotone Hermite interpolation keeps each dimension between its two
// authored limits, even beside sharp changes of width at a cuff or chin.
function tangent(a: number, b: number) {
  return a * b > 0 ? 2 * a * b / (a + b) : 0
}

export function sampleSection(rows: number[][], level: number) {
  const k = Math.min(Math.floor(level), rows.length - 2)
  const t = level - k
  return rows[k].map((a, j) => {
    const b = rows[k + 1][j]
    if (t === 0 || t === 1) return t === 0 ? a : b
    const delta = b - a
    const start = k ? tangent(a - rows[k - 1][j], delta) : delta
    const end = k + 2 < rows.length ? tangent(delta, rows[k + 2][j] - b) : delta
    return a + delta * t * t * (3 - 2 * t) + t * (1 - t) * ((1 - t) * start - t * end)
  })
}
