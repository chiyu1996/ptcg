const clamp = (value: number) => Math.max(0, Math.min(1, value))
const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from))
  return t * t * (3 - 2 * t)
}

export function dragOpeningProgress(start: number, startX: number, x: number, width: number) {
  if (width <= 0) return start
  return Math.max(start, Math.min(.58, start + Math.max(0, x - startX) / (width * .62) * .58))
}

export function openingPose(progress: number) {
  return {
    tear: smooth(0, .58, progress),
    mouth: smooth(.55, .72, progress),
    lift: smooth(.72, 1, progress),
    strip: smooth(.58, .88, progress),
  }
}

export function sealRelease(x: number, tear: number) {
  if (tear <= 0) return 0
  if (tear >= 1) return 1
  return smooth(x - .045, x + .045, tear)
}
