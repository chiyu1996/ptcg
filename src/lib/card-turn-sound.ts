export type CardTurnStyle = 'paper' | 'air'

// The moving edge displaces air first. A thinner, higher rustle follows the bend.
// Both fade out before the card lands, with no impact or pitched note.
export function createCardTurn(context: BaseAudioContext, style: CardTurnStyle) {
  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate)
  const samples = noise.getChannelData(0)
  for (let i=0; i<samples.length; i++) samples[i] = 2*Math.random()-1
  const paper = style === 'paper'

  return (start = context.currentTime) => {
    const source = context.createBufferSource()
    source.buffer = noise
    const length = (paper ? .178 : .205) * (.94 + Math.random()*.12)
    const pitch = .93 + Math.random()*.14
    const end = start + length
    const soften = context.createBiquadFilter()
    soften.type = 'lowpass'
    soften.frequency.value = paper ? 3700 : 2250
    if (paper) {
      // Roll off the bright edge as the card passes halfway through the turn.
      soften.frequency.setValueAtTime(3700,start+length*.46)
      soften.frequency.exponentialRampToValueAtTime(1450,start+length*.74)
    }
    soften.Q.value = -4
    soften.connect(context.destination)

    function sweep(from:number, peak:number, to:number, volume:number, crest:number) {
      const band = context.createBiquadFilter()
      band.type = 'bandpass'
      band.Q.value = 1.35
      const middle = start + length * crest
      band.frequency.setValueAtTime(from*pitch,start)
      band.frequency.exponentialRampToValueAtTime(peak*pitch,middle)
      band.frequency.exponentialRampToValueAtTime(to*pitch,end)
      const gain = context.createGain()
      gain.gain.setValueAtTime(0,start)
      gain.gain.linearRampToValueAtTime(volume*.2,start+length*.2)
      gain.gain.linearRampToValueAtTime(volume,middle)
      if (!paper) gain.gain.linearRampToValueAtTime(volume*.34,start+length*.8)
      gain.gain.exponentialRampToValueAtTime(.0001,end)
      source.connect(band).connect(gain).connect(soften)
    }
    sweep(640, paper ? 1170 : 990, 570, paper ? .122 : .10, .46)
    sweep(1320, paper ? 2390 : 1690, 1020, paper ? .032 : .022, paper ? .55 : .64)
    source.start(start,Math.random()*.7,length)
  }
}
