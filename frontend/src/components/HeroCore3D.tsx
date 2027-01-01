import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

type FadeMaterial = { mat: THREE.Material & { opacity: number }; base: number }

const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

export function HeroCore3D() {
  const hostRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const hostEl = hostRef.current
    if (!hostEl) return
    const section = hostEl.closest('section')
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    renderer.setClearColor(0x000000, 0)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
    hostEl.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80)
    camera.position.set(0, 0, 10)

    const pmrem = new THREE.PMREMGenerator(renderer)
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.08)
    scene.environment = envRT.texture

    const fadeMats: FadeMaterial[] = []
    const root = new THREE.Group()
    scene.add(root)

    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xbfa9ff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.6, 24, 24), glowMat)
    root.add(glow)
    fadeMats.push({ mat: glowMat, base: 0.9 })

    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x43307a,
      metalness: 0.8,
      roughness: 0.3,
      flatShading: true,
      emissive: 0x5b21b6,
      emissiveIntensity: 0.5,
      envMapIntensity: 0.8,
    })
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, 1), coreMat)
    root.add(core)

    const shellMat = new THREE.MeshPhysicalMaterial({
      color: 0x7c5cf0,
      metalness: 0.5,
      roughness: 0.14,
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide,
      flatShading: true,
      envMapIntensity: 1.2,
      depthWrite: false,
    })
    const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.48, 0), shellMat)
    root.add(shell)
    fadeMats.push({ mat: shellMat, base: 0.3 })

    const latticeMat = new THREE.LineBasicMaterial({
      color: 0xa78bfa,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const lattice = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.74, 1)),
      latticeMat,
    )
    root.add(lattice)
    fadeMats.push({ mat: latticeMat, base: 0.45 })

    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xd6c9ff,
      metalness: 1,
      roughness: 0.25,
      transparent: true,
      opacity: 0.95,
      envMapIntensity: 1.1,
    })
    const beadMat = new THREE.MeshBasicMaterial({
      color: 0x8ea2ff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    fadeMats.push({ mat: ringMat, base: 0.95 }, { mat: beadMat, base: 0.95 })

    const ringsGroup = new THREE.Group()
    root.add(ringsGroup)
    const ringDefs = [
      { radius: 2.15, rot: [Math.PI / 2.2, 0, 0.4] as const, speed: 0.32 },
      { radius: 2.55, rot: [Math.PI / 1.8, 0.6, -0.3] as const, speed: -0.22 },
      { radius: 2.95, rot: [Math.PI / 2.6, -0.5, 0.9] as const, speed: 0.16 },
    ]
    const rings = ringDefs.map((def) => {
      const group = new THREE.Group()
      group.rotation.set(def.rot[0], def.rot[1], def.rot[2])
      group.add(new THREE.Mesh(new THREE.TorusGeometry(def.radius, 0.03, 8, 72), ringMat))
      const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 10, 10), beadMat, 8)
      const dummy = new THREE.Object3D()
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2
        dummy.position.set(Math.cos(a) * def.radius, Math.sin(a) * def.radius, 0)
        dummy.updateMatrix()
        beads.setMatrixAt(i, dummy.matrix)
      }
      group.add(beads)
      ringsGroup.add(group)
      return { group, speed: def.speed }
    })

    const shardMat = new THREE.MeshStandardMaterial({
      color: 0x9f8cf5,
      metalness: 0.85,
      roughness: 0.25,
      flatShading: true,
      transparent: true,
      opacity: 0.95,
      envMapIntensity: 1,
    })
    fadeMats.push({ mat: shardMat, base: 0.95 })
    const shardCount = 16
    const shards = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.11, 0), shardMat, shardCount)
    const orbits = Array.from({ length: shardCount }, (_, i) => {
      const axis = new THREE.Vector3(Math.sin(i * 2.4), Math.cos(i * 1.7), Math.sin(i * 1.3)).normalize()
      const helper = Math.abs(axis.x) > 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
      const u = new THREE.Vector3().crossVectors(axis, helper).normalize()
      const w = new THREE.Vector3().crossVectors(axis, u).normalize()
      return {
        u,
        w,
        radius: 2.3 + ((i * 37) % 100) / 40,
        speed: 0.18 + ((i * 53) % 60) / 260,
        phase: (i / shardCount) * Math.PI * 2,
        spin: 0.6 + ((i * 29) % 50) / 60,
      }
    })
    root.add(shards)

    const tubeMat = new THREE.MeshBasicMaterial({
      color: 0x7f9dff,
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    fadeMats.push({ mat: tubeMat, base: 0.4 })
    const curves = Array.from({ length: 4 }, (_, i) => {
      const a = new THREE.Vector3().setFromSphericalCoords(0.9, 1 + i * 0.4, i * 1.7)
      const b = new THREE.Vector3().setFromSphericalCoords(2.4, 0.6 + i * 0.8, i * 2.3)
      const mid = a.clone().add(b).multiplyScalar(0.5).add(new THREE.Vector3(0, i % 2 ? 0.7 : -0.7, 0.4))
      return new THREE.QuadraticBezierCurve3(a, mid, b)
    })
    curves.forEach((curve) => {
      root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.016, 6), tubeMat))
    })

    const dotCount = 24
    const dotPositions = new Float32Array(dotCount * 3)
    const dotsGeo = new THREE.BufferGeometry()
    dotsGeo.setAttribute('position', new THREE.BufferAttribute(dotPositions, 3))
    const dotMat = new THREE.PointsMaterial({
      color: 0xd8ccff,
      size: 0.09,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    fadeMats.push({ mat: dotMat, base: 0.9 })
    const dots = new THREE.Points(dotsGeo, dotMat)
    root.add(dots)
    const dotParams = Array.from({ length: dotCount }, (_, i) => ({
      curve: curves[i % curves.length],
      t: (i / dotCount) % 1,
      speed: 0.1 + ((i * 31) % 40) / 220,
    }))

    const particleCount = 240
    const pPositions = new Float32Array(particleCount * 3)
    for (let i = 0; i < particleCount; i++) {
      const v = new THREE.Vector3().setFromSphericalCoords(
        2.6 + Math.random() * 2.2,
        Math.acos(2 * Math.random() - 1),
        Math.random() * Math.PI * 2,
      )
      pPositions[i * 3] = v.x
      pPositions[i * 3 + 1] = v.y
      pPositions[i * 3 + 2] = v.z
    }
    const pGeo = new THREE.BufferGeometry()
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3))
    const pMat = new THREE.PointsMaterial({
      color: 0x93c5fd,
      size: 0.05,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    fadeMats.push({ mat: pMat, base: 0.7 })
    const particles = new THREE.Points(pGeo, pMat)
    scene.add(particles)

    scene.add(new THREE.AmbientLight(0x94a3ff, 0.6))
    const keyLight = new THREE.PointLight(0x8b5cf6, 120, 45, 2)
    keyLight.position.set(4, 3, 6)
    const fillLight = new THREE.PointLight(0x38bdf8, 70, 45, 2)
    fillLight.position.set(-5, -2, 5)
    const rimLight = new THREE.PointLight(0xc084fc, 90, 45, 2)
    rimLight.position.set(0, 5, -6)
    scene.add(keyLight, fillLight, rimLight)

    let targetX = 0
    let targetY = 0
    let curX = 0
    let curY = 0
    const scrollState = { p: 0 }

    const onMove = (event: PointerEvent) => {
      if (!finePointer) return
      const rect = hostEl.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return
      targetX = THREE.MathUtils.clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1)
      targetY = THREE.MathUtils.clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1)
    }
    const onLeave = () => {
      targetX = 0
      targetY = 0
    }
    section?.addEventListener('pointermove', onMove)
    section?.addEventListener('pointerleave', onLeave)

    let scrollCtx: gsap.Context | undefined
    if (!reduced && section) {
      scrollCtx = gsap.context(() => {
        gsap.to(scrollState, {
          p: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: section,
            start: 'top top',
            end: 'top+=70%',
            scrub: 0.5,
            invalidateOnRefresh: true,
          },
        })
      })
    }

    const resize = () => {
      const w = hostEl.clientWidth
      const h = hostEl.clientHeight
      if (!w || !h) return
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(hostEl)

    let inView = true
    const io = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
    })
    io.observe(hostEl)

    const startTime = performance.now()
    const dummy = new THREE.Object3D()
    const dotVec = new THREE.Vector3()
    let raf = 0
    let frameCount = 0
    let frameBudget = 0
    let qualityCut = false

    const tick = () => {
      raf = requestAnimationFrame(tick)
      if (!inView || document.hidden) return
      const t = (performance.now() - startTime) / 1000
      const started = performance.now()
      curX += (targetX - curX) * 0.05
      curY += (targetY - curY) * 0.05
      const p = scrollState.p
      const fade = 1 - smoothstep(0.72, 1, p)

      root.rotation.y = curX * 0.5 + Math.sin(t * 0.14) * 0.1
      root.rotation.x = curY * 0.32 + Math.sin(t * 0.11) * 0.05
      root.scale.setScalar(1 + p * 0.5)
      root.position.set(0, p * 1.3, p * 2.2)
      camera.position.z = 10 - p * 1.6

      glow.scale.setScalar(1 + Math.sin(t * 1.6) * 0.035)
      core.rotation.y = t * 0.25
      core.rotation.x = Math.sin(t * 0.2) * 0.2
      shell.rotation.y = -t * 0.12 - curX * 0.22
      shell.rotation.z = t * 0.08
      lattice.rotation.y = t * 0.16
      lattice.rotation.x = curY * 0.28

      rings.forEach((ring, i) => {
        ring.group.rotation.z += ring.speed * 0.01 + curX * 0.002 * (i + 1)
        ring.group.scale.setScalar(1 + p * 0.55)
      })

      for (let i = 0; i < shardCount; i++) {
        const o = orbits[i]
        const a = o.phase + t * o.speed
        const r = o.radius * (1 + p * 0.6)
        dummy.position
          .copy(o.u)
          .multiplyScalar(Math.cos(a) * r)
          .addScaledVector(o.w, Math.sin(a) * r)
        dummy.rotation.set(t * o.spin, t * o.spin * 0.8, 0)
        dummy.updateMatrix()
        shards.setMatrixAt(i, dummy.matrix)
      }
      shards.instanceMatrix.needsUpdate = true

      for (let i = 0; i < dotCount; i++) {
        const d = dotParams[i]
        d.t = (d.t + d.speed * 0.016) % 1
        d.curve.getPointAt(d.t, dotVec)
        dotPositions[i * 3] = dotVec.x
        dotPositions[i * 3 + 1] = dotVec.y
        dotPositions[i * 3 + 2] = dotVec.z
      }
      dotsGeo.attributes.position.needsUpdate = true

      particles.rotation.y = t * 0.02 + curX * 0.18
      particles.rotation.x = curY * 0.12
      particles.position.x = curX * 0.35

      keyLight.position.set(4 + curX * 2.2, 3 - curY * 1.6, 6)
      fillLight.position.set(-5 + curX * 1.2, -2 - curY * 0.8, 5)

      fadeMats.forEach(({ mat, base }) => {
        mat.opacity = base * fade
      })

      renderer.render(scene, camera)

      frameCount++
      frameBudget += performance.now() - started
      if (!qualityCut && frameCount === 120 && frameBudget / 120 > 24) {
        renderer.setPixelRatio(1)
        resize()
        qualityCut = true
      }
    }

    if (reduced) {
      renderer.render(scene, camera)
      const onResizeStatic = () => {
        resize()
        renderer.render(scene, camera)
      }
      window.addEventListener('resize', onResizeStatic)
      return () => {
        window.removeEventListener('resize', onResizeStatic)
        ro.disconnect()
        io.disconnect()
        scene.traverse(disposeObject)
        envRT.dispose()
        pmrem.dispose()
        renderer.dispose()
        renderer.domElement.remove()
      }
    }

    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      section?.removeEventListener('pointermove', onMove)
      section?.removeEventListener('pointerleave', onLeave)
      ro.disconnect()
      io.disconnect()
      scrollCtx?.revert()
      scene.traverse(disposeObject)
      envRT.dispose()
      pmrem.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [])

  return <div ref={hostRef} className="home-hero-core" aria-hidden="true" />
}

function disposeObject(obj: THREE.Object3D) {
  const mesh = obj as THREE.Mesh
  if (mesh.geometry) mesh.geometry.dispose()
  const material = mesh.material as THREE.Material | THREE.Material[] | undefined
  if (!material) return
  const list = Array.isArray(material) ? material : [material]
  list.forEach((m) => m.dispose())
}