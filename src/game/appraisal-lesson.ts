import { appraisalLesson } from '../data/balance/trading.json'
import { featureUnlocked } from './unlocks'
import { gameRandom } from './random'
import { ownCard, cardValue } from './valuation'
import { residentOf } from './resident'
import { staffOffer } from './staff'
import type { BusinessState, Card, GameState, OwnedCard } from './types'

// Keep the actual seller, print, quote and batch size. This free check is a
// property of one offer, independent of the later specialist hiring lesson.
function prepareMentorOffer(business:BusinessState):BusinessState {
  const first=business.offers.find(o=>o.kind==='sell'&&o.status==='open')
  if(!first||first.card.grade||first.card.uid.startsWith('mentor-'))return business
  const card:OwnedCard={
    ...first.card, uid:`mentor-${first.card.uid}`,
    authenticity:{counterfeit:true,quality:2,assessment:'unverified'},
    condition:{version:1,defects:[
      ...(first.card.condition?.defects??[]),
      {id:'mentor-spot',kind:'stain',face:'back',severity:2,x:72,y:28,size:3.2,angle:0}
    ]}
  }
  return {...business,offers:business.offers.map(o=>o===first?{...o,card}:o)}
}

const PRINTS = [['173','ヒスイ ビリリダマ'],['174','コロトック'],['183','ミュウ'],['184','ルナトーン']] as const
export function prepareAppraisalLesson(state:GameState,business:BusinessState):GameState {
  if(state.day===1&&state.randomSeed&&state.businessOpenedDay===0&&state.xp===0)
    return {...state,business:prepareMentorOffer(business)}
  const base={...state,business}
  const offerToHire=staffOffer(state,'appraiser')
  if(state.day<2||state.appraisalLessonDay||!featureUnlocked(state,'appraiser')||offerToHire.member||!offerToHire.canHire) return base
  const offer=business.offers.find(o=>o.kind==='sell'&&!o.card.grade)
  if(!offer)return base
  const roll=gameRandom(state,'first-appraisal-lesson')
  const [number,name]=PRINTS[Math.floor(roll()*PRINTS.length)]
  const source:Card={id:'S12a-'+number,localId:number,number,name,rarity:'AR',image:`https://assets.tcgdex.net/ja/S/S12a/${number}/high.webp`,setId:'S12a',setName:'VSTARユニバース',language:'ja',source:'TCGdex'}
  const card=ownCard(source,`lesson-${state.randomSeed??'legacy'}-${number}`,state.day)
  card.authenticity={counterfeit:true,quality:2,assessment:'unverified'}
  const asking=Math.max(1,Math.round(cardValue(card)*(1+roll()*appraisalLesson.askingSpread)))
  const resident=residentOf(state)
  const lesson={...offer,card,asking,minimum:Math.max(1,Math.round(asking*appraisalLesson.minimumRate))}
  return {...base,appraisalLessonDay:state.day,business:{...business,offers:[lesson,...business.offers.filter(o=>o.id!==offer.id)]},
    resident:{...resident,visits:[...resident.visits,{id:'appraisal-lesson',kind:'appraisal',day:state.day}]}}
}
