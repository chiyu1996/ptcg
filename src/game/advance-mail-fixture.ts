import { gameReducer } from './engine'
import type { GameState } from './types'

export function awaitMail(state:GameState) {
  const end=state.gradingJobs[0].dueDay
  for(let d=state.day;d<end;d++)state=gameReducer(state,{type:'NEXT_DAY',rolls:[],id:'mail-day-'+d})
  return state
}
