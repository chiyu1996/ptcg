import profiles from '../data/story/customers.json'

// Save files refer to guests by their position in this list.
export const CUSTOMERS = profiles.map(profile => ({ ...profile, preference: 'card' as const }))
