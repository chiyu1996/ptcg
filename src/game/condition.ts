import { DEFECT_POOL, scoring } from './scoring'
import type { CardCondition, CardDefect, DefectKind, OwnedCard } from './types'

export const DEFECT_NAMES: Record<DefectKind, string> = { corner: '边角磨损', edge: '边缘白点', scratch: '表面刮痕', stain: '污点', dent: '压痕' }
export const SEVERITY_NAMES = { 1: '轻微', 2: '明显', 3: '严重' } as const
export const CONDITION_CATEGORIES = { corners: '边角', edges: '边缘', surface: '表面' } as const
type Category = keyof typeof CONDITION_CATEGORIES
const { penalties, generation, repairSizeFactor } = scoring.condition
const categoryOf = (kind: DefectKind): Category => kind === 'corner' ? 'corners' : kind === 'edge' ? 'edges' : 'surface'
const round = (n: number) => Math.round(n * 100) / 100

// Geometry is in percentage points of card width. A long, thin scratch
// has different cutoffs from a patch of whitening, dent or worn corner.
function sizeThresholds(kind:DefectKind) {
  return scoring.condition.sizeThresholds[kind === 'scratch' ? 'scratch' : 'other']
}
export function defectSeverity(mark:CardDefect):CardDefect['severity'] {
  const [noticeable,severe]=sizeThresholds(mark.kind)
  if(mark.size>=severe)return 3
  if(mark.size>=noticeable&&mark.severity===1)return 2
  return mark.severity
}
function normalizeMark(mark:CardDefect) {
  const severity=defectSeverity(mark)
  return mark.severity===severity?mark:{...mark,severity}
}
export function reduceWear(mark:CardDefect):CardDefect|undefined {
  const severity=defectSeverity(mark)
  if(severity===1)return
  const threshold=sizeThresholds(mark.kind)[severity-2]
  return {...mark,severity:severity===3?2:1,size:Math.max(.1,round(Math.min(mark.size*repairSizeFactor,threshold-.1)))}
}

function defectCount(quality: number, random: () => number) {
  if (quality < generation.pristineCutoff) return 0
  const [min,max] = quality < generation.lightCutoff ? generation.lightCount
    : quality < generation.mediumCutoff ? generation.mediumCount : generation.heavyCount
  return min + Math.floor(random() * (max - min + 1))
}

function initialSeverity(quality: number, random: () => number): CardDefect['severity'] {
  if (quality < generation.lightCutoff) return 1
  if (quality < generation.mediumCutoff) return random() < generation.mediumMinorChance ? 1 : 2
  return random() < generation.heavyNoticeableChance ? 2 : 3
}

// The instance UUID is the seed; generation never reads time or global randomness.
export function generateCondition(uid: string): CardCondition {
  let seed = 2166136261
  for (const ch of uid) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619) >>> 0
  const random = () => {
    seed = (seed + 0x6D2B79F5) | 0
    let n = Math.imul(seed ^ seed >>> 15, 1 | seed)
    n ^= n + Math.imul(n ^ n >>> 7, 61 | n)
    return ((n ^ n >>> 14) >>> 0) / 4294967296
  }
  const quality = random()
  const count = defectCount(quality,random)
  const defects: CardDefect[] = Array.from({ length: count }, (_, i) => {
    const kind = DEFECT_POOL[Math.floor(random() * DEFECT_POOL.length)]
    const severity = initialSeverity(quality,random)
    const face = random() < generation.frontChance ? 'front' : 'back'
    let x = 16 + random() * 68, y = 16 + random() * 68, angle = random() * 150 - 75
    if (kind === 'corner') {
      const corner = Math.floor(random() * 4)
      x = corner === 1 || corner === 2 ? 100 : 0
      y = corner >= 2 ? 100 : 0
      angle = corner * 90
    } else if (kind === 'edge') {
      const edge = Math.floor(random() * 4)
      if (edge % 2 === 0) x = edge === 0 ? .8 : 99.2
      else y = edge === 1 ? .6 : 99.4
      angle = edge % 2 === 0 ? 90 : 0
    }
    const {base, perSeverity, variation} = kind === 'scratch' ? generation.scratchSize : generation.otherSize
    return { id: `wear-${i}`, kind, face, severity, x: round(x), y: round(y), size: round(base + severity * perSeverity + random() * variation), angle: round(angle) }
  })
  return { version: 1, defects: defects.map(normalizeMark) }
}

/** Factory roller lines occur on some freshly unwrapped copies, in addition to edge and handling wear. */
export function packCondition(uid:string, condition:CardCondition):CardCondition {
  let seed=2166136261
  for(const char of 'press:'+uid)seed=Math.imul(seed^char.charCodeAt(0),16777619)>>>0
  if(seed%100>=generation.factoryLinePercent)return condition
  return {...condition,defects:[...condition.defects,{id:'factory-line',kind:'scratch',face:'front',severity:2,
    x:25+(seed>>>8)%50,y:24+(seed>>>16)%53,size:18,angle:(seed&128)?0:90}]}
}
export const defectName=(defect:CardDefect)=>defect.id==='factory-line'?'出厂压线':DEFECT_NAMES[defect.kind]

export function conditionOf(card: Pick<OwnedCard, 'uid' | 'condition'>): CardCondition {
  const condition=card.condition ?? generateCondition(card.uid)
  return condition.defects.some(d=>defectSeverity(d)!==d.severity)
    ? {...condition,defects:condition.defects.map(normalizeMark)}
    : condition
}

export function assessCondition(condition: CardCondition) {
  const deductions = condition.defects.map(defect => ({ defectId: defect.id, category: categoryOf(defect.kind), points: penalties[defect.kind][defectSeverity(defect) - 1] }))
  const score = (category: Category) => Math.max(1, Math.round((10 - deductions.filter(d => d.category === category).reduce((sum, d) => sum + d.points, 0)) * 10) / 10)
  const corners = score('corners'), edges = score('edges'), surface = score('surface')
  // Every visible mark contributes; the weakest subscore determines the integer grade.
  const grade = Math.floor(Math.min(corners, edges, surface))
  return { grade, corners, edges, surface, deductions }
}

export function isCardCondition(value: unknown): value is CardCondition {
  if (!value || typeof value !== 'object') return false
  const c = value as CardCondition
  if (c.version !== 1 || !Array.isArray(c.defects) || c.defects.length > 32) return false
  const finite = (n: unknown, min: number, max: number) => typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max
  return new Set(c.defects.map(d => d?.id)).size === c.defects.length && c.defects.every(d => d && typeof d.id === 'string' && d.id.length > 0 && Object.hasOwn(DEFECT_NAMES, d.kind) && ['front', 'back'].includes(d.face) && [1, 2, 3].includes(d.severity) && finite(d.x, 0, 100) && finite(d.y, 0, 100) && finite(d.size, .1, 20) && finite(d.angle, -360, 360))
}
