import { Converter } from 'opencc-js/t2cn'
const convert=Converter({from:'tw',to:'cn'})
export function simplifiedChinese(text:string):string { return convert(text) }
