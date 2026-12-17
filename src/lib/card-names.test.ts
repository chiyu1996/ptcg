import { describe, expect, it } from 'vitest'
import { chineseCardName } from './card-names'

describe('Japanese card name notes', () => {
  it('adds a verified Chinese name without replacing or changing the Japanese original', () => {
    const card={language:'ja' as const,name:'スボミー'}
    expect(chineseCardName(card)).toBe('含羞苞')
    expect(card.name).toBe('スボミー')
  })
  it('uses species names before conflicting regional card IDs', () => {
    expect(chineseCardName({language:'ja',name:'フシギダネ'})).toBe('妙蛙种子')
    expect(chineseCardName({language:'ja',name:'ピカチュウex'})).toBe('皮卡丘ex')
  })
  it('retains mechanics suffixes and translates a recognized mega species', () => {
    expect(chineseCardName({language:'ja',name:'メガジュカインex'})).toBe('超级蜥蜴王ex')
    expect(chineseCardName({language:'ja',name:'リザードンVSTAR'})).toBe('喷火龙VSTAR')
  })
  it('does not guess unknown names or annotate Chinese cards', () => {
    expect(chineseCardName({language:'ja',name:'未公開のカード'})).toBeUndefined()
    expect(chineseCardName({language:'zh-tw',name:'皮卡丘'})).toBeUndefined()
  })
  it('keeps verified form names and explicitly reviewed trainer names', () => {
    expect(chineseCardName({language:'ja',name:'ガチグマ アカツキex'})).toBe('月月熊 赫月ex')
    expect(chineseCardName({language:'ja',name:'ワザマシン デヴォリューション'})).toBe('招式学习器 衰退')
    expect(chineseCardName({language:'ja',name:'ヒートロトムex'})).toBe('加热洛托姆ex')
  })
})
