import { useEffect, useMemo, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { CanvasTexture, DoubleSide, Group, Mesh, PMREMGenerator, SRGBColorSpace, Texture } from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { cardImageUrl } from './CardImage'
import { cardBackFor } from '../lib/card-back'
import { openingPose } from '../lib/pack-opening'
import { deformFoil, foilGeometry, wrapperTexture } from './pack-foil'
import type { OpeningSession } from './PackReveal'

export interface PackPlayback { progress: number; reducedMotion: boolean }
interface SceneProps { session: OpeningSession; playback: RefObject<PackPlayback>; onUnavailable: () => void }

function useWrapperArt(session: OpeningSession) {
  const base = useMemo(() => wrapperTexture(session.name), [session.name])
  const back = useMemo(() => wrapperTexture(session.name, true), [session.name])
  const [loaded, setLoaded] = useState<Texture>()
  useEffect(() => {
    let active = true, generated: Texture | undefined
    const product = session.image?.includes('tw_SV8aF_pkg.png') ? '/images/tw-sv8a-pack.png' : session.image
    const productUsable = product && !product.includes('www.pokemon-card.com/ex/sv8a/')
    const image = new Image(); image.crossOrigin = 'anonymous'
    const load = (src: string, isProduct: boolean) => {
      image.onload = () => {
        if (!active) return
        generated = wrapperTexture(session.name, false, image, isProduct); setLoaded(generated)
      }
      image.onerror = () => { if (active && isProduct && session.cover) load(session.cover, false) }
      image.src = cardImageUrl(src, true) || '/images/eevee.webp'
    }
    const source = productUsable ? product : session.cover
    if (source) load(source, !!productUsable)
    return () => { active = false; image.onload = null; image.onerror = null; image.src = ''; generated?.dispose() }
  }, [session])
  useEffect(() => () => { base.dispose(); back.dispose() }, [base, back])
  return { front: loaded || base, back }
}

function useCardBack(session: OpeningSession) {
  const src = cardBackFor(session.cards[0]).image
  const [loaded, setLoaded] = useState<{ src: string; map: Texture }>()
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 358
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#e2bd69'; ctx.fillRect(0, 0, 256, 358); ctx.fillStyle = '#21465d'; ctx.fillRect(10, 10, 236, 338)
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff0bd'; ctx.font = 'bold 24px Georgia'; ctx.fillText('POKÉ MART', 128, 170)
    const map: Texture = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; return map
  }, [])
  useEffect(() => {
    let active = true, generated: Texture | undefined
    const image = new Image()
    if (src) {
      image.onload = () => {
        if (!active) return
        generated = new Texture(image); generated.colorSpace = SRGBColorSpace; generated.needsUpdate = true
        setLoaded({ src, map: generated })
      }
      image.src = src
    }
    return () => { active = false; image.onload = null; generated?.dispose() }
  }, [src])
  useEffect(() => () => texture.dispose(), [texture])
  return loaded && loaded.src === src ? loaded.map : texture
}

function StudioEnvironment() {
  const { gl, scene } = useThree()
  useEffect(() => {
    const generator = new PMREMGenerator(gl), room = new RoomEnvironment()
    const target = generator.fromScene(room, .04)
    scene.environment = target.texture
    return () => { scene.environment = null; target.dispose(); room.dispose(); generator.dispose() }
  }, [gl, scene])
  return null
}

function FoilPack({ session, playback }: Omit<SceneProps, 'onUnavailable'>) {
  const art = useWrapperArt(session), cardBack = useCardBack(session)
  const front = useMemo(() => foilGeometry(), []), back = useMemo(() => foilGeometry(), []), strip = useMemo(() => foilGeometry(true), [])
  const pack = useRef<Group>(null), ribbon = useRef<Group>(null), stack = useRef<Group>(null), shadow = useRef<Mesh>(null)
  const previous = useRef(-1)
  useEffect(() => () => { front.dispose(); back.dispose(); strip.dispose() }, [front, back, strip])
  useFrame(({ clock, camera }) => {
    const progress = playback.current.progress, pose = openingPose(progress)
    if (previous.current !== progress) {
      deformFoil(front, pose.tear, pose.mouth, false)
      deformFoil(back, pose.tear, pose.mouth, false, true)
      deformFoil(strip, pose.tear, pose.mouth, true)
      previous.current = progress
    }
    if (pack.current) {
      const idle = playback.current.reducedMotion ? 0 : Math.sin(clock.elapsedTime * 1.2) * .018
      pack.current.rotation.set(-.08 + pose.mouth * .04, -.22 + pose.lift * .08 + idle, -.025 - pose.tear * .035)
      pack.current.position.y = -.25 - pose.lift * .3
    }
    if (ribbon.current) {
      ribbon.current.position.set(pose.strip * 1.1, pose.strip * 1.6, pose.strip * .4)
      ribbon.current.rotation.z = -pose.strip * .55
      ribbon.current.visible = pose.strip < .99
    }
    if (stack.current) {
      stack.current.position.set(-pose.lift * .14, -.3 + pose.lift * 3.2, pose.lift * .3)
      stack.current.rotation.z = -pose.lift * .06
    }
    camera.position.set(0, .55 + pose.lift * .5, 8 + pose.lift * 1.8)
    camera.lookAt(0, pose.lift * .75, 0)
    if (shadow.current) shadow.current.scale.setScalar(1 - pose.lift * .08)
  })
  return <>
    <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.32, 0]} receiveShadow>
      <circleGeometry args={[2.7, 64]} /><shadowMaterial transparent opacity={.22} />
    </mesh>
    <group ref={pack}>
      <group ref={stack}>
        {[0, 1, 2, 3].map(i => <group key={i} position={[i * .016, i * .014, -.045 + i * .025]}>
          <mesh castShadow><boxGeometry args={[2.02, 2.82, .018]} /><meshStandardMaterial color="#ece9d6" roughness={.75} /></mesh>
          <mesh position={[0, 0, .011]}><planeGeometry args={[1.98, 2.78]} /><meshStandardMaterial map={cardBack} roughness={.48} /></mesh>
        </group>)}
      </group>
      <mesh geometry={back} castShadow><meshStandardMaterial map={art.back} side={DoubleSide} metalness={.68} roughness={.37} /></mesh>
      <mesh geometry={front} castShadow><meshStandardMaterial map={art.front} side={DoubleSide} metalness={.6} roughness={.35} /></mesh>
      {/* Closed edge folds, with enough depth for a real wrapper silhouette. */}
      {[-1, 1].map(side => <mesh key={side} position={[side * 1.245, -.26, 0]} castShadow>
        <boxGeometry args={[.018, 3.27, .12]} /><meshStandardMaterial color="#8b9e91" metalness={.8} roughness={.3} />
      </mesh>)}
      <group ref={ribbon}>
        <mesh geometry={strip} castShadow><meshStandardMaterial map={art.front} side={DoubleSide} metalness={.78} roughness={.29} /></mesh>
      </group>
    </group>
  </>
}

export default function PackOpeningScene({ session, playback, onUnavailable }: SceneProps) {
  return <Canvas camera={{ position: [0, .55, 8], fov: 39 }} dpr={[1, 1.5]} shadows
    gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
    fallback={<div className="pack-webgl-fallback">当前设备无法显示 3D，可直接揭晓卡牌。</div>}
    onCreated={({ gl }) => { gl.domElement.addEventListener('webglcontextlost', onUnavailable, { once: true }) }}>
    <StudioEnvironment />
    <ambientLight intensity={1.25} />
    <directionalLight position={[-3, 5, 5]} intensity={3} color="#fff1cc" castShadow shadow-mapSize={[1024, 1024]} />
    <directionalLight position={[4, 1, 3]} intensity={2.5} color="#cfe5dd" />
    <directionalLight position={[0, 4, -2]} intensity={2.7} color="#fff9dd" />
    <FoilPack session={session} playback={playback} />
  </Canvas>
}
