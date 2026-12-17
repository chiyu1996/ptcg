import {recordFinance} from './accounting'
import {gameRandom} from './random'
import {shopTier} from './shop-tiers'
import type {GameAction,GameState,LedgerEntry} from './types'

type Contract={principal:number;due:number}
export type Banking={
  investment?:Contract
  loan?:Contract&{remaining:number}
  lastReturn?:{day:number;profit:number}
}
export const amounts=[1000,3000,5000]
export const bankOpen=(s:GameState)=>shopTier(s).tier>=3
export const owed=(amount:number)=>amount+amount/20
export function validBank(s:GameState){
  if(s.bank===undefined)return true
  if(!s.bank||typeof s.bank!=='object'||Array.isArray(s.bank))return false
  const {investment:i,loan:l,lastReturn:r}=s.bank
  const valid=(c:Contract)=>!!c&&amounts.includes(c.principal)&&Number.isSafeInteger(c.due)&&c.due>0
  return (i===undefined||valid(i)&&i.due>s.day&&i.due<=s.day+3)
    &&(l===undefined||valid(l)&&l.due<=s.day+7&&Number.isSafeInteger(l.remaining)&&l.remaining>0&&l.remaining<=owed(l.principal))
    &&(r===undefined||!!r&&Number.isSafeInteger(r.day)&&r.day<=s.day&&r.day>=1&&Number.isSafeInteger(r.profit)&&Math.abs(r.profit)<=1000)
}
// Principal moves between cash, investments and liabilities. Only interest and returns affect daily profit.
function transact(s:GameState,bank:Banking,id:string,cashChange:number,profit:number,text:string){
  const entry:LedgerEntry={id:'bank-'+id,kind:'bank',day:s.day,amount:profit,text}
  return {...s,bank,cash:s.cash+cashChange,finance:recordFinance(s,[entry]),ledger:[entry,...s.ledger].slice(0,100)}
}
export function bankingAction(s:GameState,a:GameAction){
  if(a.type!=='INVEST'&&a.type!=='BORROW'&&a.type!=='REPAY')return
  if(!bankOpen(s))return s
  const bank=s.bank??{}
  let next:GameState
  if(a.type==='REPAY'){
    if(!bank.loan||s.cash<bank.loan.remaining)return s
    next=transact(s,{...bank,loan:undefined},a.id,-bank.loan.remaining,0,'结清借款 ¥'+bank.loan.remaining)
  }else{
    const principal=a.amount
    if(!amounts.includes(principal))return s
    if(a.type==='BORROW'){
      if(bank.loan)return s
      const loan={principal,due:s.day+7,remaining:owed(principal)}
      next=transact(s,{...bank,loan},a.id,principal,principal-loan.remaining,'贷款到账 ¥'+principal+' · 利息')
    }else{
      if(bank.investment||s.cash<principal||bank.loan&&bank.loan.due<=s.day)return s
      next=transact(s,{...bank,investment:{principal,due:s.day+3}},a.id,-principal,0,'投资卡市 ¥'+principal)
    }
  }
  return {...next,processed:[...s.processed,a.id].slice(-500)}
}
export function settleBank(s:GameState){
  const investment=s.bank?.investment
  if(investment&&investment.due<=s.day){
    const profit=investment.principal*(Math.floor(gameRandom(s,'investment:'+investment.due)()*41)-20)/100
    s=transact(s,{...s.bank,investment:undefined,lastReturn:{day:s.day,profit}},'return-'+s.day,investment.principal+profit,profit,'卡市投资到期 · 本金 ¥'+investment.principal+' · 盈亏')
  }
  const loan=s.bank?.loan
  if(loan&&loan.due<=s.day&&s.cash>0){
    const payment=Math.min(s.cash,loan.remaining)
    const remaining=loan.remaining-payment
    s=transact(s,{...s.bank,loan:remaining?{...loan,remaining}:undefined},'auto-'+s.day,-payment,0,'自动还贷 ¥'+payment)
  }
  return s
}
