// src/components/PortalEfects.jsx
import * as THREE from 'three'
import React, { useRef, useEffect, useMemo, forwardRef, useImperativeHandle } from 'react'
import { extend, useFrame, useThree } from '@react-three/fiber'
import { useGLTF, useTexture, OrbitControls, Center, Sparkles } from '@react-three/drei'
import { Physics, usePlane, useBox, useSphere } from '@react-three/cannon'
import { shaderMaterial } from '@react-three/drei'
import portalVertexShader from '../shaders/portal/vertex.glsl'
import portalFragmentShader from '../shaders/portal/fragment.glsl'

// Shader del portal (base con degradado)
const PortalMaterial = shaderMaterial(
  { uTime: 0, uColorStart: new THREE.Color('#3bb3ff'), uColorEnd: new THREE.Color('#001b44') },
  portalVertexShader,
  portalFragmentShader
)
extend({ PortalMaterial })

const PORTAL_SCALE = 1.6
const ROOM_HALF = 1.5
const BOUNCE = 0.9
const FRICTION = 0.12

function Ground() {
  const [ref] = usePlane(() => ({
    rotation: [-Math.PI / 2, 0, 0],
    position: [0, -0.01, 0],
    type: 'Static',
    restitution: BOUNCE,
    friction: FRICTION
  }))
  return (
    <mesh ref={ref} receiveShadow>
      <planeGeometry args={[10, 10]} />
      <meshStandardMaterial color="#2b2b2b" transparent opacity={0.25} />
    </mesh>
  )
}

function Walls() {
  usePlane(() => ({ position: [ ROOM_HALF, 1, 0], rotation: [0, -Math.PI/2, 0], type: 'Static', restitution: BOUNCE, friction: FRICTION }))
  usePlane(() => ({ position: [-ROOM_HALF, 1, 0], rotation: [0,  Math.PI/2, 0], type: 'Static', restitution: BOUNCE, friction: FRICTION }))
  usePlane(() => ({ position: [0, 1,  ROOM_HALF], rotation: [0,  Math.PI,   0], type: 'Static', restitution: BOUNCE, friction: FRICTION }))
  usePlane(() => ({ position: [0, 1, -ROOM_HALF], rotation: [0,  0,         0], type: 'Static', restitution: BOUNCE, friction: FRICTION }))
  return null
}

/* ===== Caja interactiva (teclado/click) ===== */
const Box = forwardRef(function Box({ position, size = 0.46, color = '#ffb74d', onClickSound }, ref) {
  const [meshRef, api] = useBox(() => ({
    mass: 1, position, args: [size, size, size], restitution: BOUNCE, friction: FRICTION
  }))

  useImperativeHandle(ref, () => ({
    impulse: (v = [0,0,0]) => api.applyImpulse(v, [0,0,0]),
    mesh: meshRef.current
  }), [api])

  useEffect(() => {
    api.applyImpulse([(Math.random()-0.5)*1.2, Math.random()*0.6, (Math.random()-0.5)*1.2], [0,0,0])
  }, [api])

  return (
    <mesh
      ref={meshRef}
      castShadow
      onPointerDown={(e) => {
        e.stopPropagation()
        // pequeño empujón hacia arriba + un poco hacia cámara
        const camDir = new THREE.Vector3()
        e.camera.getWorldDirection(camDir)
        const kick = [ -camDir.x * 0.4, 0.25, -camDir.z * 0.4 ]
        api.applyImpulse(kick, [0,0,0])

        // sonido propio de la caja
        if (onClickSound) onClickSound()
      }}
    >
      <boxGeometry args={[size, size, size]} />
      <meshStandardMaterial color={color} />
    </mesh>
  )
})

function Ball({ position, radius = 0.32, color = '#4dd0e1' }) {
  const [ref, api] = useSphere(() => ({
    mass: 1, position, args: [radius], restitution: BOUNCE, friction: FRICTION
  }))
  useEffect(() => {
    api.applyImpulse([(Math.random()-0.5)*1.2, Math.random()*0.6, (Math.random()-0.5)*1.2], [0,0,0])
  }, [api])
  return (
    <mesh ref={ref} castShadow>
      <sphereGeometry args={[radius, 24, 24]} />
      <meshStandardMaterial color={color} />
    </mesh>
  )
}

export default function PortalEfects() {
  const { nodes } = useGLTF('./models/portal.glb')
  const bakedTexture = useTexture('/models/baked.jpg')
  bakedTexture.flipY = false

  const portalRef = useRef()
  const { camera, gl } = useThree()

  // Sonidos por caja
  const listenerRef = useRef(null)
  const boxSoundA = useRef(null)
  const boxSoundB = useRef(null)

  useEffect(() => {
    camera.position.set(2.6, 1.2, 4.2)
    camera.lookAt(0, 1, 0)
  }, [camera])

  // Tick del shader del portal
  useFrame((_, delta) => {
    if (portalRef.current) portalRef.current.uTime += delta
  })

  // 4 objetos exactos
  const spots = useMemo(
    () => [
      [-0.6, 1.5, -0.4], // Caja A
      [ 0.5, 1.7,  0.3], // Caja B
      [ 0.2, 1.6, -0.6], // Esfera 1
      [-0.3, 1.8,  0.5], // Esfera 2
    ],
    []
  )

  /* ====== Carga de sonidos y desbloqueo de autoplay ====== */
  useEffect(() => {
    const listener = new THREE.AudioListener()
    listenerRef.current = listener
    camera.add(listener)

    const sA = new THREE.Audio(listener)
    const sB = new THREE.Audio(listener)
    boxSoundA.current = sA
    boxSoundB.current = sB

    const loader = new THREE.AudioLoader()
    let disposed = false

    loader.load('./sounds/boxA.mp3', (buffer) => {
      if (disposed) return
      sA.setBuffer(buffer)
      sA.setLoop(false)
      sA.setVolume(0.8)
    })
    loader.load('./sounds/boxB.mp3', (buffer) => {
      if (disposed) return
      sB.setBuffer(buffer)
      sB.setLoop(false)
      sB.setVolume(0.8)
    })

    const resume = () => {
      const ctx = listener.context
      if (ctx.state !== 'running') ctx.resume()
      gl.domElement.removeEventListener('pointerdown', resume)
      window.removeEventListener('keydown', resume)
    }
    gl.domElement.addEventListener('pointerdown', resume, { once: true })
    window.addEventListener('keydown', resume, { once: true })

    return () => {
      disposed = true
      gl.domElement.removeEventListener('pointerdown', resume)
      window.removeEventListener('keydown', resume)
      ;[sA, sB].forEach(s => { if (s && s.isPlaying) s.stop(); if (s) s.disconnect() })
      camera.remove(listener)
    }
  }, [camera, gl.domElement])

  /* ====== Teclado: WASD/Flechas mueven ambas cajas ====== */
  const boxARef = useRef(null)
  const boxBRef = useRef(null)
  useEffect(() => {
    const onKey = (e) => {
      if (!boxARef.current || !boxBRef.current) return
      const strong = e.shiftKey ? 2.0 : 1.0
      let impulse = null
      const k = e.key.toLowerCase()
      if (k === 'arrowup' || k === 'w') impulse = [0, 0, -0.8*strong]
      if (k === 'arrowdown' || k === 's') impulse = [0, 0,  0.8*strong]
      if (k === 'arrowleft' || k === 'a') impulse = [-0.8*strong, 0, 0]
      if (k === 'arrowright' || k === 'd') impulse = [ 0.8*strong, 0, 0]
      if (!impulse) return
      boxARef.current.impulse(impulse)
      boxBRef.current.impulse(impulse)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Helpers para reproducir (asegurando stop+play)
  const playBoxA = () => {
    if (!boxSoundA.current?.buffer) return
    try { if (boxSoundA.current.isPlaying) boxSoundA.current.stop(); boxSoundA.current.play() } catch {}
  }
  const playBoxB = () => {
    if (!boxSoundB.current?.buffer) return
    try { if (boxSoundB.current.isPlaying) boxSoundB.current.stop(); boxSoundB.current.play() } catch {}
  }

  return (
    <>
      <OrbitControls makeDefault minDistance={1.6} maxDistance={7} target={[0, 1, 0]} />
      <color args={['#030202']} attach="background" />
      <ambientLight intensity={0.35} />
      <directionalLight position={[5, 5, 5]} intensity={1.1} castShadow />
      <pointLight position={[0, 2.2, 0]} intensity={1.6} distance={5} />

      <Physics gravity={[0, -9.81, 0]}>
        <Center>
          <group scale={[PORTAL_SCALE, PORTAL_SCALE, PORTAL_SCALE]}>
            <mesh geometry={nodes.baked.geometry}>
              <meshBasicMaterial map={bakedTexture} />
            </mesh>

            <mesh geometry={nodes.poleLightA.geometry} position={nodes.poleLightA.position}>
              <meshBasicMaterial color="#ffffe5" />
            </mesh>

            <mesh geometry={nodes.poleLightB.geometry} position={nodes.poleLightB.position}>
              <meshBasicMaterial color="#ffffe5" />
            </mesh>

            {/* Portal: basic + shader encima */}
            <mesh
              geometry={nodes.portalLight.geometry}
              position={nodes.portalLight.position}
              rotation={nodes.portalLight.rotation}
            >
              <meshBasicMaterial color="#eaf7ff" />
              <portalMaterial ref={portalRef} />
            </mesh>

            <Sparkles size={5} scale={[4, 2, 4]} position-y={1} speed={0.2} count={28} />
          </group>

          <Walls />
          <Ground />

          {/* 4 objetos (2 cajas con click + 2 esferas) */}
          <Box ref={boxARef} position={spots[0]} color="#ffb74d" onClickSound={playBoxA} />
          <Box ref={boxBRef} position={spots[1]} color="#f48fb1" onClickSound={playBoxB} />
          <Ball position={spots[2]} color="#4dd0e1" />
          <Ball position={spots[3]} color="#a5d6a7" />
        </Center>
      </Physics>
    </>
  )
}
