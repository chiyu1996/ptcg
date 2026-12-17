import { CanvasTexture, PlaneGeometry, SRGBColorSpace } from 'three'
import { sealRelease } from '../lib/pack-opening'

export const PACK_WIDTH = 2.5
export const PACK_BOTTOM = -1.9
export const PACK_SEAM = 1.38
export const PACK_TOP = 1.9

export function foilGeometry(strip = false) {
  const bottom = strip ? PACK_SEAM : PACK_BOTTOM, top = strip ? PACK_TOP : PACK_SEAM
  const geometry = new PlaneGeometry(PACK_WIDTH, top - bottom, 48, strip ? 8 : 40)
  const positions = geometry.attributes.position, uv = geometry.attributes.uv
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i) + (top + bottom) / 2
    positions.setY(i, y)
    uv.setY(i, (y - PACK_BOTTOM) / (PACK_TOP - PACK_BOTTOM))
  }
  return geometry
}

export function deformFoil(geometry: PlaneGeometry, tear: number, mouth: number, strip: boolean, back = false) {
  const positions = geometry.attributes.position, uv = geometry.attributes.uv
  for (let i = 0; i < positions.count; i++) {
    const u = uv.getX(i), v = uv.getY(i), x = (u - .5) * PACK_WIDTH
    const originalY = PACK_BOTTOM + v * (PACK_TOP - PACK_BOTTOM)
    const jag = (Math.sin(u * 173) * .018 + Math.sin(u * 69) * .012) * tear
    const released = sealRelease(u, tear), side = back ? -1 : 1
    let y = originalY, z = side * (.055 + Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * .14)
    // Small geometric creases catch the moving light, rather than a flat picture.
    z += side * Math.sin(u * 85 + Math.sin(v * 10) * 2) * .008 * Math.pow(Math.abs(v - .5) * 2, 3)
    if (strip) {
      const height = (originalY - PACK_SEAM) / (PACK_TOP - PACK_SEAM)
      y += jag * (1 - height) + released * (.22 + (1 - u) * .38)
      z += released * (.24 + Math.sin(u * 3 + height * 1.4) * .25)
      // Wrinkled heat-seal ridges on the detachable ribbon.
      z += Math.sin(u * 230) * .012
    } else {
      const lip = Math.pow(Math.max(0, (originalY - .65) / (PACK_SEAM - .65)), 3)
      y += lip * (jag - mouth * .12)
      z += side * lip * mouth * .33
      if (originalY < -1.63) z += Math.sin(u * 230) * .012
    }
    positions.setXYZ(i, x, y, z)
  }
  positions.needsUpdate = true
  geometry.computeVertexNormals()
}

export function wrapperTexture(name: string, back = false, art?: HTMLImageElement, productImage = false) {
  const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 1152
  const ctx = canvas.getContext('2d')!
  const metal = ctx.createLinearGradient(0, 0, 768, 300)
  for (const [stop, color] of [[0, '#b7c2be'], [.12, '#f5f0d9'], [.25, '#768f87'], [.4, '#e5e9d1'], [.64, '#fff8dc'], [.8, '#80968b'], [1, '#d2d7ba']] as [number, string][]) metal.addColorStop(stop, color)
  ctx.fillStyle = metal; ctx.fillRect(0, 0, 768, 1152)
  const body = ctx.createLinearGradient(0, 100, 700, 1000)
  body.addColorStop(0, '#1b4c50'); body.addColorStop(.45, '#427b70'); body.addColorStop(1, '#173c47')
  ctx.fillStyle = body; ctx.fillRect(30, 150, 708, 875)
  if (art && !back) {
    ctx.save()
    if (productImage) {
      ctx.fillStyle = '#b3b5aa'; ctx.fillRect(28, 155, 712, 870)
      ctx.drawImage(art, 28, 155, 712, 870)
    } else {
      ctx.beginPath(); ctx.roundRect(68, 300, 632, 620, 85); ctx.clip()
      const scale = Math.max(632 / art.width, 620 / art.height)
      ctx.drawImage(art, 384 - art.width * scale / 2, 610 - art.height * scale / 2, art.width * scale, art.height * scale)
      const shade = ctx.createLinearGradient(0, 300, 0, 920)
      shade.addColorStop(0, '#153d45cc'); shade.addColorStop(.3, '#153d4500'); shade.addColorStop(1, '#153d45dd')
      ctx.fillStyle = shade; ctx.fillRect(68, 300, 632, 620)
    }
    ctx.restore()
  }
  // A complete local design also works if the source image is unavailable.
  if (!productImage || !art || back) {
    ctx.strokeStyle = '#d8d69b'; ctx.lineWidth = 2
    for (let i = 0; i < 8; i++) {
      const x = 95 + ((i * 137) % 590), y = 320 + ((i * 193) % 520)
      ctx.beginPath(); ctx.moveTo(x - 10, y); ctx.lineTo(x + 10, y); ctx.moveTo(x, y - 10); ctx.lineTo(x, y + 10); ctx.stroke()
    }
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff2b4'; ctx.font = 'bold 66px Georgia, serif'; ctx.fillText('POKÉ MART', 384, 255)
    ctx.font = '24px sans-serif'; ctx.fillText(back ? 'COLLECT · DISCOVER · TREASURE' : 'YOUR NEXT DISCOVERY', 384, 300)
    if (back) {
      ctx.strokeStyle = '#d1dfc8'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(384, 580, 120, 0, Math.PI * 2); ctx.moveTo(264, 580); ctx.lineTo(504, 580); ctx.stroke()
      ctx.beginPath(); ctx.arc(384, 580, 32, 0, Math.PI * 2); ctx.fillStyle = '#254f50'; ctx.fill(); ctx.stroke()
      ctx.fillStyle = '#ece9c9'; ctx.fillRect(170, 825, 428, 120); ctx.fillStyle = '#214749'
      for (let i = 0; i < 75; i++) ctx.fillRect(185 + i * 5.3, 840, i % 3 === 0 ? 3 : 1, 82)
    }
    ctx.fillStyle = '#fff3cb'; ctx.font = 'bold 36px sans-serif'
    const title = name.length > 20 ? name.slice(0, 19) + '…' : name
    ctx.fillText(title, 384, 990, 640)
  }
  ctx.strokeStyle = '#485f5c80'; ctx.lineWidth = 2
  for (let x = 10; x < 768; x += 7) { ctx.beginPath(); ctx.moveTo(x, 8); ctx.lineTo(x, 130); ctx.moveTo(x, 1042); ctx.lineTo(x, 1144); ctx.stroke() }
  ctx.fillStyle = '#2f4d4a'; ctx.textAlign = 'center'; ctx.font = 'bold 24px sans-serif'; ctx.fillText('←  TEAR HERE  →', 384, 95)
  const texture = new CanvasTexture(canvas); texture.colorSpace = SRGBColorSpace; texture.anisotropy = 4
  return texture
}
