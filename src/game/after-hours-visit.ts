import type { GameState } from './types'

export type NightActivity = NonNullable<GameState['afterHoursVisit']>['activity']
export const isNightActivity = (value: unknown): value is NightActivity =>
  value === 'auction' || value === 'weekly' || value === 'blind'

const tonight = (state: GameState) => state.afterHoursVisit?.day === state.day ? state.afterHoursVisit : undefined
export const nightActivity = (state: GameState) => tonight(state)?.activity
export const nightFinished = (state: GameState) => tonight(state)?.closed === true
export function activityAvailable(state: GameState, activity: NightActivity): boolean {
  const visit = tonight(state)
  return !visit || (!visit.closed && visit.activity === activity)
}

export const recordNightVisit = (state: GameState, activity: NightActivity): GameState =>
  tonight(state) ? state : { ...state, afterHoursVisit: { day: state.day, activity } }
