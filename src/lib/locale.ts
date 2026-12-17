import type { Language } from '../game/types'
import { chineseCardName } from './card-names'
import { simplifiedChinese } from './simplify'
export { simplifiedChinese } from './simplify'

const series:Record<string,string>={
  'テラスタルフェスex':'太晶庆典 ex','VSTARユニバース':'VSTAR 宇宙','VMAXクライマックス':'VMAX 巅峰',
  'ポケモンカード151':'宝可梦 151','イーブイヒーローズ':'伊布英雄','ドリームリーグ':'梦之联盟',
  'TAGTEAMGXタッグオールスターズ':'TAG TEAM GX 全明星','超電ブレイカー':'超电突围','ストームエメラルダ':'风暴翡翠',
}
export function displayName(name:string,language:Language='ja'):string {
  const translated=chineseCardName({name,language})??series[name.replace(/\s/g,'')]
  if(translated)return translated
  return /[ぁ-ヿ]/u.test(name)?'未收录卡牌':simplifiedChinese(name)
}
export function displaySetName(name:string):string {
  return series[name.replace(/\s/g,'')]??(/[ぁ-ヿ]/u.test(name)?'其他系列':simplifiedChinese(name))
}
