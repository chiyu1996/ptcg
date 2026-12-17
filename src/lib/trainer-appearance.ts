const STYLES = ['trainer', 'ranger', 'student', 'collector', 'hiker', 'athlete', 'researcher', 'artist'] as const
const LABELS = ['旅行训练家', '森林巡游者', '校园新星', '城市收藏家', '山野旅人', '运动少年', '卡牌研究员', '街头画师'] as const
const COATS = [
  ['#e45d53', '#ff9271', '#a43c4a'], ['#329aab', '#77cdd1', '#276178'],
  ['#61a765', '#b5d581', '#3d7253'], ['#c46b9d', '#f1aac5', '#8a497e'],
  ['#3f86c6', '#90c8ed', '#32568d'], ['#e4ae43', '#ffe08b', '#ad7741'],
  ['#8967b5', '#c6a1df', '#5a468d'], ['#dd8649', '#ffc17c', '#a65b40'],
] as const
const SKINS = [['#efc49a', '#c78e70'], ['#dca578', '#aa7057'], ['#b67d58', '#81563f'], ['#f3d5b4', '#cf9f86'], ['#916047', '#684334']] as const
const HAIR = ['#3d3541', '#744b3c', '#29364c', '#c1954f', '#8c4760', '#a4aabb'] as const
const TROUSERS = ['#3f526d', '#56525e', '#536447', '#775a49'] as const
const EYES = ['#387a9a', '#4a9174', '#ae7544', '#7664a3', '#3e566d'] as const
const POSES = ['wave', 'strap', 'hip', 'counter'] as const

function hash(seed: string) {
  let value = 2166136261
  for (let i = 0; i < seed.length; i++) value = Math.imul(value ^ seed.charCodeAt(i), 16777619)
  // Mix high bits into low bits before selecting small, power-of-two palettes.
  value = Math.imul(value ^ (value >>> 16), 0x85ebca6b)
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35)
  value ^= value >>> 16
  return value >>> 0
}

// Visitor IDs are saved already, so appearance survives reloads without a save migration.
// Each feature has its own seed: clothing and silhouette do not reveal trade or authenticity.
export function trainerAppearance(visitorId: string) {
  const pick = (part: string, count: number) => hash(`${visitorId}:${part}`) % count
  const style = pick('style', STYLES.length)
  const [coat, highlight, shade] = COATS[pick('coat', COATS.length)]
  const [skin, skinShade] = SKINS[pick('skin', SKINS.length)]
  return {
    style: STYLES[style], label: LABELS[style], coat, highlight, shade, skin, skinShade,
    hair: HAIR[pick('hair', HAIR.length)], haircut: pick('cut', 6),
    eyeColor: EYES[pick('eyes', EYES.length)], pose: POSES[pick('pose', POSES.length)],
    trousers: TROUSERS[pick('trousers', TROUSERS.length)], accessory: pick('accessory', 3),
  }
}
