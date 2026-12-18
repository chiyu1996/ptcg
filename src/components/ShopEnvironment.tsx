import { memo } from 'react'
import '../styles/components/counter-art.css'

export const ShopEnvironment = memo(function ShopEnvironment({tier=1}:{tier?:number}) {
  return <img className="shop-environment pixel-shop-environment counter-painting" data-art-style="pixel-shop" data-architecture={tier}
    src={`/images/shop-rooms/counter-${tier}.png?v=shop3`} width="512" height="152" alt="" aria-hidden="true" draggable={false}/>
})
