import guides from '../data/story/guides.json'
import { gradingUnlocked, unlockLevel } from './progression'
import type { GameState, Page } from './types'

export const FEATURE_LEVELS = { afterHours:2, staff:2, instantBox:3, cashier:3, appraiser:3, grading:3, restoration:4, shelfAutomation:4, forger:5 } as const
export type Feature = keyof typeof FEATURE_LEVELS
export const featureUnlocked = (state:GameState,feature:Feature) => unlockLevel(state)>=FEATURE_LEVELS[feature]&&(feature!=='grading'||gradingUnlocked(state))
export const pageUnlocked = (state:GameState,page:Page) => page==='operations'?featureUnlocked(state,'afterHours'):page==='workshop'?featureUnlocked(state,'staff'):page==='grading'?featureUnlocked(state,'grading'):true

// JSON imports widen literals. Check the route IDs before handing them to navigation.
const guidePages = ['operations', 'workshop', 'shelves', 'grading'] as const satisfies readonly Page[]
const guideArticles = ['auction', 'staff', 'grading', 'restoration', 'collection'] as const
const guideLevels = [2, 3, 4, 5, 6, 7] as const

function readGuide(entry: typeof guides[number]) {
  const page = guidePages.find(id=>id===entry.page)
  const article = guideArticles.find(id=>id===entry.article)
  const level = guideLevels.find(n=>n===entry.level)
  if (!page || !article || !level || !entry.title.trim() || !entry.text.trim())
    throw new Error('Invalid entry in guides.json: ' + entry.title)
  return {...entry, level, page, article} as const
}

export const UNLOCK_GUIDES: readonly ReturnType<typeof readGuide>[] = guides.map(readGuide)
export const guidesForLevels = (from:number,to:number) => UNLOCK_GUIDES.filter(g=>g.level>from&&g.level<=to)
