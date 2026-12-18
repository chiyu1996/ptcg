import type { Card, CatalogSet, CounterCustomer, GameAction, GameState, OwnedCard, Page, Product, SetResponse } from './game/types'

export interface ViewProps {
  state: GameState
  language: 'ja'
  setId: string
  selectSet: (id: string) => void
  sets: CatalogSet[]
  data?: SetResponse
  loading: boolean
  error: string
  retry: () => void
  navigate: (page: Page) => void
  buy: (product: Product) => void
  list: (item: OwnedCard) => boolean
  detail: (card: Card | OwnedCard) => void
  inspectCustomer: (guest: CounterCustomer, opener: HTMLElement) => void
  unlist: (id: string) => void
  reprice: (id: string) => void
  notify: (text: string) => void
  shopBlocked: boolean
  act: (action: GameAction, message: string) => boolean
}
