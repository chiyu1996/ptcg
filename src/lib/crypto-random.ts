export const newId = () => crypto.randomUUID()

export function randomRoll() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296
}
