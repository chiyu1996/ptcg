import { gradingUnlocked, levelOf } from './progression'
import type { GameState, Page } from './types'

export const FEATURE_LEVELS = { afterHours:2, staff:2, instantBox:3, cashier:3, appraiser:3, grading:3, restoration:4, shelfAutomation:4, forger:5 } as const
export type Feature = keyof typeof FEATURE_LEVELS
export const featureUnlocked = (state:GameState,feature:Feature) => levelOf(state.xp)>=FEATURE_LEVELS[feature]&&(feature!=='grading'||gradingUnlocked(state))
export const pageUnlocked = (state:GameState,page:Page) => page==='operations'?featureUnlocked(state,'afterHours'):page==='workshop'?featureUnlocked(state,'staff'):page==='grading'?featureUnlocked(state,'grading'):true

export const UNLOCK_GUIDES = [
  {level:2,title:'闭店后的收藏会',text:'处理完当天的所有客人，再打开「小店后街」。仓库拍卖可以买真卡；每第 7 天的主题拍卖能送拍自己的卡，平日可提前报名；盲盒是有限奖池，抽出的卡不会放回。',page:'operations',article:'auction'},
  {level:2,title:'第一位伙伴：导购',text:'在「后台工作室」招募导购。付薪后，魅力会增加下一营业日的来客数。记得为工资留好周转金。',page:'workshop',article:'staff'},
  {level:3,title:'一键开盒与新店员',text:'现在能一键拆完一盒 20 包，发光的高罕卡等你亲手翻开。工作室可招募收银员和鉴定师，收银员按你设的金额门槛接单，鉴定师每天能验卡 6 次。',page:'workshop',article:'staff'},
  {level:3,title:'CCIC 评级委托',text:'打开「卡片评级」，移动放大镜扫描卡片两面，从已发现的瑕疵估分，再向机构送评。每次最多挂 3 张委托，按营业日返回；评级并不保证升值。',page:'grading',article:'grading'},
  {level:4,title:'修复工作台与 PCG',text:'进入后台工作室，招募修复员后，每天可以修复 3 次。修复可能改善也可能损伤卡，送评识破修复痕迹会拒评且不退费用。现在也可以向 PCG 送评。',page:'workshop',article:'restoration'},
  {level:4,title:'让收银员照看货架',text:'在货架的「店员理货」开启自动补货与定价。只搬运已有库存，不花钱进货；高价卡与寄售合约留给你亲自处理。',page:'shelves',article:'collection'},
  {level:5,title:'制假员与 CGC',text:'后台工作室新增制假员，可为已识破的自有假卡做游戏内伪装，每日 2 次。假卡送评仍极易被发现，卡与费用都会被没收。CGC 现在也已开放。',page:'workshop',article:'staff'},
  {level:5,title:'品相评级仪',text:'可以在评级处购置品相评级仪。配备后可以自动送评，机构仍按卡面实际品相定级。',page:'grading',article:'grading'},
  {level:6,title:'BGS 评级通道',text:'BGS 已开放，支持半分评级，按卡牌的角、边与表面决定分数。先检查品相与送评费用，再考虑是否值得送评。',page:'grading',article:'grading'},
  {level:7,title:'PSA 评级通道',text:'PSA 已开放。这是小店最后一条评级通道，审查修复痕迹更严格；高额送评费也要算进经营成本。',page:'grading',article:'grading'},
] as const
export const guidesForLevels = (from:number,to:number) => UNLOCK_GUIDES.filter(g=>g.level>from&&g.level<=to)
