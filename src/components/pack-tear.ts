export const TEAR_SEGMENTS = 96
const SEAM = 14

// Distances start at the gripped edge. Both halves read the same heights in %.
export function createTearPath(seed = Math.floor(Math.random() * 2 ** 32)) {
  const heights = new Float32Array(TEAR_SEGMENTS + 1)
  heights[0] = SEAM
  let tip = 0, filled = 0, bias = 0, slope = 0, drift = 0

  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 31 - 1
  }

  function advance(tear: number, pull: number) {
    tip = Math.max(tip, Math.min(1, tear))
    const target = -3 * Math.max(-1, Math.min(1, pull))
    // Grow by distance, never by frame. Changing grip cannot reshape an old cut.
    while (filled < tip * TEAR_SEGMENTS) {
      bias += (target - bias) * .18
      slope = slope * .76 + noise() * .28
      drift = drift * .84 + slope
      // The crack wanders along the seal, with fine burrs and occasional deep nicks.
      const burr = noise() * .26 + noise() ** 9 * .72
      heights[++filled] = SEAM + bias + Math.tanh(drift) + burr
    }
  }

  function height(t: number) {
    if (t <= 0 || t > tip) return SEAM
    const x = t * TEAR_SEGMENTS, left = Math.floor(x), right = Math.ceil(x)
    return heights[left] + (heights[right] - heights[left]) * (x - left)
  }

  return { advance, height }
}
