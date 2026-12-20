import { memo } from 'react'
import '../styles/components/counter-art.css'

export const ShopEnvironment = memo(function ShopEnvironment({tier=1}:{tier?:number}) {
  return <img className="shop-environment pixel-shop-environment counter-painting" data-art-style="pixel-shop" data-architecture={tier}
    src={`/images/shop-rooms/cartoon/counter-${tier}.webp`} width="2172" height="724" alt="" aria-hidden="true" draggable={false}/>
})
