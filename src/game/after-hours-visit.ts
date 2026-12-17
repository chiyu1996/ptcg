import type { GameState } from './types'

export type NightActivity = 'auction' | 'blind'
export const nightActivity = (state: GameState) => state.afterHoursVisit?.day === state.day ? state.afterHoursVisit.activity : undefined
export const activityAvailable = (state: GameState, activity: NightActivity) => !nightActivity(state) || nightActivity(state) === activity
export const recordNightVisit = (state: GameState, activity: NightActivity): GameState => ({ ...state, afterHoursVisit: { day: state.day, activity } })
