import { useEffect, useRef, useState } from 'react'
import type { BufferGeometry, Group, Material, Mesh } from 'three'
import { AudioLines, Check, Languages, Layers, MousePointer2, NotebookText, Sparkles } from 'lucide-react'

const WAVE_BARS = [0.7, 1.4, 1, 1.7, 1.2, 1.9, 0.9, 1.5, 0.8]

const DEFAULT_STATS = [
  { Icon: AudioLines, value: '3.0k', label: 'Words Heard' },
  { Icon: NotebookText, value: '141', label: 'Sentences' },
  { Icon: Layers, value: '0', label: 'Subjects' },
]

export function HeroGlassScene({
  stats,
}: {
  stats?: { words: string; sentences: string; subjects: string }
}) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [fallback, setFallback] = useState(false)

  const statValues = stats
    ? [
        { Icon: AudioLines, value: stats.words, label: 'Words Heard' },
        { Icon: NotebookText, value: stats.sentences, label: 'Sentences' },
        { Icon: Layers, value: stats.subjects, label: 'Subjects' },
      ]
    : DEFAULT_STATS

  useEffect(() => {
    const host = hostRef.current
    const canvas = canvasRef.current
    const frame = host?.querySelector<HTMLElement>('.hero-3d-frame')
    if (!host || !canvas || !frame) return

    let cancelled = false
    let cleanup = () => {}

    const boot = async () => {
      try {
        const THREE = await import('three')
        if (cancelled) return

        const renderer = new THREE.WebGLRenderer({
          canvas,
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
        })
        renderer.setClearColor(0x000000, 0)
        renderer.outputColorSpace = THREE.SRGBColorSpace
        renderer.toneMapping = THREE.ACESFilmicToneMapping
        renderer.toneMappingExposure = 1.12

        const scene = new THREE.Scene()
        const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100)
        camera.position.set(0, 0, 10.4)

        const pmrem = new THREE.PMREMGenerator(renderer)
        const envScene = new (await import('three/examples/jsm/environments/RoomEnvironment.js')).RoomEnvironment()
        const envTarget = pmrem.fromScene(envScene, 0.04)
        scene.environment = envTarget.texture
        ;(envScene as { dispose?: () => void }).dispose?.()

        scene.add(new THREE.AmbientLight(0x7f8fff, 0.45))
        const keyLight = new THREE.DirectionalLight(0xe7efff, 1.9)
        keyLight.position.set(4.5, 5.5, 6)
        scene.add(keyLight)
        const orangeLight = new THREE.PointLight(0xff7a18, 42, 20, 2)
        orangeLight.position.set(-3.8, 1.6, 3.6)
        scene.add(orangeLight)
        const violetLight = new THREE.PointLight(0x6d5bff, 38, 20, 2)
        violetLight.position.set(3.5, -1.9, 2.8)
        scene.add(violetLight)

        const rig = new THREE.Group()
        rig.position.set(0.3, 0.08, 0)
        scene.add(rig)

        const geometries: BufferGeometry[] = []
        const materials: Material[] = []
        const trackGeo = <T extends BufferGeometry>(geo: T): T => {
          geometries.push(geo)
          return geo
        }
        const trackMat = <T extends Material>(mat: T): T => {
          materials.push(mat)
          return mat
        }

        const roundedCardGeo = (width: number, height: number, depth: number, radius: number) => {
          const x = -width / 2
          const y = -height / 2
          const shape = new THREE.Shape()
          shape.moveTo(x + radius, y)
          shape.lineTo(x + width - radius, y)
          shape.quadraticCurveTo(x + width, y, x + width, y + radius)
          shape.lineTo(x + width, y + height - radius)
          shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height)
          shape.lineTo(x + radius, y + height)
          shape.quadraticCurveTo(x, y + height, x, y + height - radius)
          shape.lineTo(x, y + radius)
          shape.quadraticCurveTo(x, y, x + radius, y)
          const geo = new THREE.ExtrudeGeometry(shape, {
            depth,
            bevelEnabled: true,
            bevelSegments: 3,
            steps: 1,
            bevelSize: 0.05,
            bevelThickness: 0.05,
            curveSegments: 10,
          })
          geo.center()
          return trackGeo(geo)
        }

        const makeGlass = (color: number, attenuation: number, opacity = 0.8) =>
          trackMat(
            new THREE.MeshPhysicalMaterial({
              color,
              metalness: 0.06,
              roughness: 0.1,
              transmission: 0.9,
              thickness: 0.9,
              ior: 1.46,
              clearcoat: 1,
              clearcoatRoughness: 0.06,
              transparent: true,
              opacity,
              envMapIntensity: 1.5,
              attenuationColor: new THREE.Color(attenuation),
              attenuationDistance: 3.4,
            }),
          )

        // Main deep-violet core + crisp outer glass slab
        const core = new THREE.Mesh(
          roundedCardGeo(3.05, 3.75, 0.14, 0.34),
          trackMat(
            new THREE.MeshStandardMaterial({
              color: 0x261552,
              metalness: 0.5,
              roughness: 0.3,
              emissive: 0x3b1f8f,
              emissiveIntensity: 0.5,
            }),
          ),
        )
        core.position.z = -0.16
        rig.add(core)

        const halo = new THREE.Mesh(
          roundedCardGeo(3.58, 4.34, 0.08, 0.44),
          trackMat(
            new THREE.MeshBasicMaterial({
              color: 0x7fb4ff,
              transparent: true,
              opacity: 0.32,
            }),
          ),
        )
        halo.position.z = -0.08
        halo.scale.set(1.035, 1.035, 1)
        rig.add(halo)

        const mainGlass = new THREE.Mesh(roundedCardGeo(3.5, 4.24, 0.24, 0.42), makeGlass(0xa6c8ff, 0x6d5bff, 0.78))
        mainGlass.position.z = 0.12
        rig.add(mainGlass)

        // Glowing orange sound ring and 3D waveform bars
        const orangeMat = trackMat(
          new THREE.MeshPhysicalMaterial({
            color: 0xff8c2e,
            emissive: 0xff6a0a,
            emissiveIntensity: 1.15,
            roughness: 0.24,
            metalness: 0.2,
            clearcoat: 1,
            clearcoatRoughness: 0.15,
          }),
        )
        const soundRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.52, 0.052, 20, 96)), orangeMat)
        soundRing.position.set(0, 0.86, 0.36)
        rig.add(soundRing)

        const soundDot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.115, 24, 24)), orangeMat)
        soundDot.position.set(0, 0.86, 0.38)
        rig.add(soundDot)

        const skyRing = new THREE.Mesh(
          trackGeo(new THREE.TorusGeometry(0.76, 0.018, 12, 96)),
          trackMat(new THREE.MeshBasicMaterial({ color: 0xb9d4ff, transparent: true, opacity: 0.42 })),
        )
        skyRing.position.set(0, 0.86, 0.3)
        rig.add(skyRing)

        const bars: Mesh[] = []
        const barHeights = [0.34, 0.72, 1.1, 0.56, 0.92, 0.46, 0.68]
        barHeights.forEach((height, index) => {
          const radius = 0.075
          const bar = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(radius, height, 6, 12)), orangeMat)
          bar.position.set((index - 3) * 0.25, -0.92, 0.38)
          bar.userData.phase = index * 0.85
          rig.add(bar)
          bars.push(bar)
        })

        // Floating glass tiles around the main slab
        const floats: { group: Group; baseY: number; baseRz: number }[] = []
        const addFloat = (
          width: number,
          height: number,
          x: number,
          y: number,
          z: number,
          color: number,
          attenuation: number,
          rotY: number,
          rotX: number,
          rotZ: number,
          accent: number,
        ) => {
          const group = new THREE.Group()
          group.position.set(x, y, z)
          group.rotation.set(rotX, rotY, rotZ)

          const slab = new THREE.Mesh(roundedCardGeo(width, height, 0.12, 0.24), makeGlass(color, attenuation, 0.66))
          group.add(slab)

          const stripMat =
            accent === 0xff7a18
              ? orangeMat
              : trackMat(
                  new THREE.MeshPhysicalMaterial({
                    color: accent,
                    emissive: accent,
                    emissiveIntensity: 0.85,
                    roughness: 0.25,
                    metalness: 0.15,
                  }),
                )
          const strip = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.05, Math.min(width * 0.36, 0.6), 4, 10)), stripMat)
          strip.rotation.z = Math.PI / 2
          strip.position.set(-width * 0.18, 0.04, 0.14)
          group.add(strip)

          const dot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.065, 16, 16)), stripMat)
          dot.position.set(width * 0.3, 0.04, 0.14)
          group.add(dot)

          rig.add(group)
          floats.push({ group, baseY: y, baseRz: rotZ })
        }

        addFloat(1.65, 0.75, -2.35, 1.3, 0.95, 0x9bc4ff, 0x3f6dff, 0.34, -0.08, 0.08, 0x7fb4ff)
        addFloat(1.55, 0.92, 2.4, 0.45, 1.15, 0xbba5ff, 0x6d3cff, -0.34, 0.06, -0.07, 0xff7a18)
        addFloat(1.45, 0.64, -2.05, -1.5, 1.3, 0xa9d0ff, 0x3561e8, 0.26, 0.12, -0.05, 0x8fb8ff)
        addFloat(1.18, 0.54, 2.12, 1.98, 0.8, 0xd0b8ff, 0x7a3cff, -0.24, -0.05, 0.09, 0xff7a18)

        // Orbital rings + drifting dust for depth
        const orbitA = new THREE.Mesh(
          trackGeo(new THREE.TorusGeometry(2.85, 0.014, 8, 128)),
          trackMat(new THREE.MeshBasicMaterial({ color: 0x8fb8ff, transparent: true, opacity: 0.38 })),
        )
        orbitA.rotation.set(1.12, 0.38, 0.2)
        rig.add(orbitA)
        const orbitB = new THREE.Mesh(
          trackGeo(new THREE.TorusGeometry(3.18, 0.012, 8, 128)),
          trackMat(new THREE.MeshBasicMaterial({ color: 0xff8a3a, transparent: true, opacity: 0.34 })),
        )
        orbitB.rotation.set(1.24, -0.46, -0.34)
        rig.add(orbitB)

        const dustGeo = trackGeo(new THREE.BufferGeometry())
        const dustPositions = new Float32Array(36 * 3)
        const dustColors = new Float32Array(36 * 3)
        const dustColor = new THREE.Color()
        for (let i = 0; i < 36; i += 1) {
          const angle = (i * 2.399963) % (Math.PI * 2)
          const radius = 2.4 + ((i * 37) % 100) / 42
          dustPositions[i * 3] = Math.cos(angle) * radius
          dustPositions[i * 3 + 1] = Math.sin(angle * 1.31) * 2.4
          dustPositions[i * 3 + 2] = -1.6 + ((i * 53) % 100) / 35
          dustColor.set(i % 3 === 0 ? 0xff8a3a : i % 3 === 1 ? 0x8fb8ff : 0xc4a8ff)
          dustColors[i * 3] = dustColor.r
          dustColors[i * 3 + 1] = dustColor.g
          dustColors[i * 3 + 2] = dustColor.b
        }
        dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3))
        dustGeo.setAttribute('color', new THREE.BufferAttribute(dustColors, 3))
        const dust = new THREE.Points(
          dustGeo,
          trackMat(
            new THREE.PointsMaterial({
              size: 0.055,
              vertexColors: true,
              transparent: true,
              opacity: 0.82,
              depthWrite: false,
            }),
          ),
        )
        rig.add(dust)

        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
        let targetX = 0
        let targetY = 0
        let currentX = 0
        let currentY = 0
        let raf = 0
        let inView = true
        let elapsed = 0
        let lastTime = 0

        const render = () => renderer.render(scene, camera)

        const resize = () => {
          const rect = frame.getBoundingClientRect()
          const width = Math.max(1, Math.round(rect.width))
          const height = Math.max(1, Math.round(rect.height))
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
          renderer.setSize(width, height, false)
          camera.aspect = width / height
          camera.updateProjectionMatrix()
          if (reduce) render()
        }

        const applyPose = () => {
          rig.rotation.y = currentX * 0.42 + Math.sin(elapsed * 0.35) * 0.055
          rig.rotation.x = currentY * 0.26 + Math.cos(elapsed * 0.3) * 0.025
          rig.position.x = 0.3 + currentX * 0.34
          rig.position.y = 0.08 + Math.sin(elapsed * 0.55) * 0.055
          camera.position.x = currentX * 0.26
          camera.position.y = -currentY * 0.2
          camera.lookAt(0, 0, 0)

          floats.forEach((item, index) => {
            item.group.position.y = item.baseY + Math.sin(elapsed * 0.82 + index * 1.7) * 0.075
            item.group.rotation.z = item.baseRz + Math.sin(elapsed * 0.55 + index) * 0.03
          })
          bars.forEach((bar, index) => {
            bar.scale.y = 1 + Math.sin(elapsed * 2.6 + (bar.userData.phase as number)) * 0.15
          })
          const pulse = 1 + Math.sin(elapsed * 1.7) * 0.035
          soundRing.scale.setScalar(pulse)
          skyRing.rotation.z = elapsed * 0.14
          orbitA.rotation.z = 0.2 + elapsed * 0.03
          orbitB.rotation.z = -0.34 - elapsed * 0.024
          dust.rotation.y = elapsed * 0.035
          host.style.setProperty('--hero-px', currentX.toFixed(3))
          host.style.setProperty('--hero-py', currentY.toFixed(3))
        }

        const tick = (now: number) => {
          raf = 0
          const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016
          lastTime = now
          elapsed += dt
          const ease = 1 - Math.exp(-dt * 6.5)
          currentX += (targetX - currentX) * ease
          currentY += (targetY - currentY) * ease
          applyPose()
          render()
          if (inView && !document.hidden && !reduce) raf = requestAnimationFrame(tick)
        }

        const kick = () => {
          if (raf || reduce || !inView || document.hidden) return
          lastTime = 0
          raf = requestAnimationFrame(tick)
        }

        const source = (host.closest('.home-hero') as HTMLElement | null) ?? host
        const onPointerMove = (event: PointerEvent) => {
          if (reduce || event.pointerType === 'touch') return
          const rect = frame.getBoundingClientRect()
          if (!rect.width || !rect.height) return
          const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1
          const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1
          targetX = Math.max(-1.15, Math.min(1.15, nx))
          targetY = Math.max(-1.15, Math.min(1.15, ny))
          kick()
        }
        const onPointerLeave = () => {
          targetX = 0
          targetY = 0
          kick()
        }
        if (!reduce) {
          source.addEventListener('pointermove', onPointerMove, { passive: true })
          source.addEventListener('pointerleave', onPointerLeave)
        }
        document.addEventListener('visibilitychange', kick)

        const resizeObserver = new ResizeObserver(resize)
        resizeObserver.observe(frame)
        window.addEventListener('resize', resize)

        const intersectionObserver =
          'IntersectionObserver' in window
            ? new IntersectionObserver(
                (entries) => {
                  inView = Boolean(entries[0]?.isIntersecting)
                  if (inView) kick()
                },
                { threshold: 0.05 },
              )
            : null
        intersectionObserver?.observe(frame)

        resize()
        applyPose()
        render()
        kick()

        cleanup = () => {
          if (raf) cancelAnimationFrame(raf)
          raf = 0
          resizeObserver.disconnect()
          intersectionObserver?.disconnect()
          window.removeEventListener('resize', resize)
          document.removeEventListener('visibilitychange', kick)
          source.removeEventListener('pointermove', onPointerMove)
          source.removeEventListener('pointerleave', onPointerLeave)
          geometries.forEach((geo) => geo.dispose())
          materials.forEach((mat) => mat.dispose())
          envTarget.dispose()
          pmrem.dispose()
          renderer.dispose()
          renderer.forceContextLoss()
        }

        if (cancelled) cleanup()
      } catch {
        if (!cancelled) setFallback(true)
      }
    }

    void boot()
    return () => {
      cancelled = true
      cleanup()
    }
  }, [])

  return (
    <div ref={hostRef} className={`home-hero-visual hero-3d-shell${fallback ? ' is-fallback' : ''}`} aria-hidden="true">
      <div className="hero-3d-frame">
        <div className="hero-3d-fallback" />
        <canvas ref={canvasRef} className="hero-3d-canvas" />
        <span className="hero-3d-chip">
          <Sparkles size={12} /> EchoCare Glass
        </span>
        <span className="hero-3d-chip hero-3d-chip-live">
          <i /> Live
        </span>
      </div>

      <div className="home-art-card home-art-translate animate-float-soft">
        <div className="home-art-head">
          <span className="home-art-icon">
            <Languages size={13} />
          </span>
          <span className="home-art-title">
            Urdu <span className="home-art-arrow">→</span> English
          </span>
          <span className="home-art-live" />
        </div>
        <div className="home-art-translate-body">
          <span className="home-art-wave">
            {WAVE_BARS.map((height, bar) => (
              <i key={bar} style={{ height: `${height}em`, animationDelay: `${bar * 0.11}s` }} />
            ))}
          </span>
          <p>Lecture ka main point yahaan hai...</p>
        </div>
        <span className="home-art-pill">
          <Check size={10} strokeWidth={3.2} /> Translated
        </span>
      </div>

      <div className="home-art-card home-art-notes animate-float-soft" style={{ animationDelay: '-2.6s' }}>
        <div className="home-art-head">
          <span className="home-art-icon">
            <Sparkles size={13} />
          </span>
          <span className="home-art-title">AI Notes Helper</span>
        </div>
        <ul>
          {['Key Points', 'Summary', 'Study Guide'].map((item) => (
            <li key={item}>
              <span className="home-art-check">
                <Check size={9} strokeWidth={3.4} />
              </span>
              {item}
            </li>
          ))}
        </ul>
      </div>

      <div className="home-art-card home-art-stats">
        {statValues.map((stat) => (
          <div key={stat.label} className="home-art-stat">
            <span className="home-art-stat-icon">
              <stat.Icon size={13} />
            </span>
            <span className="min-w-0">
              <strong>{stat.value}</strong>
              <small>{stat.label}</small>
            </span>
          </div>
        ))}
      </div>

      <span className="home-hero-script">
        Learn
        <br />
        Without
        <br />
        Limits
      </span>

      <p className="hero-3d-hint">
        <MousePointer2 size={12} /> Move your cursor to tilt the glass
      </p>
    </div>
  )
}
