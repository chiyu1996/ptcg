import { expect, it } from 'vitest'
import { assessCondition, generateCondition, isCardCondition } from './condition'
import type { CardCondition, CardDefect } from './types'

const defect = (changes: Partial<CardDefect> = {}): CardDefect => ({ id: 'a', kind: 'scratch', face: 'front', severity: 1, x: 40, y: 50, size: 8, angle: 25, ...changes })
const profile = (...defects: CardDefect[]): CardCondition => ({ version: 1, defects })

it('assigns stable per-instance condition, independent of rendering or grading time', () => {
  const first = generateCondition('owned-card-a')
  expect(generateCondition('owned-card-a')).toEqual(first)
  expect(JSON.parse(JSON.stringify(first))).toEqual(first)
  const profiles = Array.from({ length: 100 }, (_, i) => generateCondition(`owned-${i}`))
  expect(profiles.every(isCardCondition)).toBe(true)
  expect(new Set(profiles.map(p => JSON.stringify(p))).size).toBeGreaterThan(50)
  const grades = profiles.map(p => assessCondition(p).grade)
  expect(grades.every(grade => grade >= 1 && grade <= 10)).toBe(true)
  expect(new Set(grades).size).toBeGreaterThanOrEqual(5)
})

it('awards ten only to an undamaged card and shows the reason for visible deductions', () => {
  expect(assessCondition(profile())).toMatchObject({ grade: 10, corners: 10, edges: 10, surface: 10 })
  const scratched = assessCondition(profile(defect()))
  expect(scratched).toMatchObject({ grade: 9, corners: 10, edges: 10, surface: 9.7 })
  expect(scratched.deductions[0]).toMatchObject({ defectId: 'a', category: 'surface', points: .3 })
})

it('uses the same rule on both faces, with stronger and accumulated damage reducing scores', () => {
  expect(assessCondition(profile(defect({ face: 'back' }))).grade).toBe(9)
  expect(assessCondition(profile(defect({ kind: 'corner', severity: 3 }))).grade).toBe(7)
  expect(assessCondition(profile(defect({ kind: 'dent', severity: 3 }))).grade).toBe(6)
  const dents = ['a', 'b', 'c'].map(id => defect({ id, kind: 'dent', severity: 3 }))
  expect(assessCondition(profile(...dents)).grade).toBe(1)
  const one = assessCondition(profile(defect({ kind: 'edge', size: 3, severity: 2 })))
  const two = assessCondition(profile(defect({ kind: 'edge', size: 3, severity: 2 }), defect({ id: 'b', kind: 'edge', size: 3, severity: 2 })))
  expect(two.edges).toBe(8.4)
  expect(two.grade).toBeLessThan(one.grade)
})

it('rejects nonfinite geometry, unknown damage and oversized profiles in saves', () => {
  for (const bad of [null, {}, { version: 2, defects: [] }, profile(defect({ x: NaN })), profile(defect({ y: 101 })), profile(defect({ size: -1 })), profile(defect({ angle: Infinity })), { version: 1, defects: [{ ...defect(), kind: 'unknown' }] }, profile(...Array(33).fill(defect()))]) expect(isCardCondition(bad)).toBe(false)
  expect(isCardCondition(profile(defect()))).toBe(true)
})
