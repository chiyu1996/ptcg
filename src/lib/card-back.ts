import type { Card } from '../game/types'
import internationalBackPreview from '../assets/card-back-international.webp?inline'
import japaneseBackPreview from '../assets/card-back-japanese.webp?inline'

export function cardBackFor(card: {language:Card['language']|'zh-cn';setId:string}): { image?: string; fallback?: string; label: string; note: string; source?: string } {
  if (card.language === 'zh-tw'||card.language==='zh-cn') return {
    image: '/images/card-back-international.jpg', fallback: internationalBackPreview, label: card.language==='zh-cn'?'简中通用卡背':'繁中通用卡背',
    note: `${card.language==='zh-cn'?'简中':'繁中'}通用卡背图；不是此收藏的实物背面照片，瑕疵为游戏模拟。`,
    source: 'https://github.com/suenz001/ptcg-tw-sim/blob/main/src/lib/assets/pokemon-card-back.jpg',
  }
  // Original Japanese vintage cards have a different back. Restrict this
  // reference to recognizable standard modern expansion codes.
  if (/^(?:SV\d|S\d|SM\d|XY\d|BW\d|DP\d|DPt\d|L\d|M\d|ADV\d|PCG\d|VS\d|web\d|e\d)/i.test(card.setId)) return {
    image: '/images/card-back-japanese.jpg', fallback: japaneseBackPreview, label: '日版现代通用卡背',
    note: '日版现代通用卡背图；不是此收藏的实物背面照片，瑕疵为游戏模拟。',
    source: 'https://github.com/arunbab996/pokemontcg/blob/bd11c3ebde5cc62a39fd0dd6e8047e2a6eca2de1/public/cardback-jp.jpg',
  }
  return { label: '游戏示意卡背', note: '此系列的卡背版本尚未核对，暂用游戏示意卡背；瑕疵为游戏模拟。' }
}
