import { useEffect, useRef } from 'react'

/* Элементы благоустройства и геометрия застройки для 3D-вида */
export type LandEl =
  | { t: 'tree'; x: number; y: number; r: number }
  | {
      t: 'lawn' | 'path' | 'drive' | 'parking' | 'play' | 'sport' | 'water'
      x: number
      y: number
      w: number
      h: number
    }

export interface BldGeom {
  x: number
  y: number
  w: number
  h: number
  f: number
  t: 'slab' | 'tower'
}

export interface SiteParams3D {
  w: number
  h: number
  setback: number
}

const LAND_STYLE: Record<string, { color: number; h: number }> = {
  lawn: { color: 0x69a854, h: 0.28 },
  path: { color: 0xc7c3ba, h: 0.22 },
  drive: { color: 0x4a4d52, h: 0.2 },
  parking: { color: 0x55585e, h: 0.22 },
  play: { color: 0xd99136, h: 0.5 },
  sport: { color: 0x2f7de0, h: 0.5 },
  water: { color: 0x3d8ec4, h: 0.55 },
}

const CAR_COLORS = [0xe8e8e8, 0x9aa0a6, 0x30343a, 0x2e4a78, 0x8a3030, 0x3c5a3c]

/* фасадная текстура: стены + сетка окон, генерируется на canvas */
function facadeCanvas(wM: number, hM: number, base: string, win: string): HTMLCanvasElement {
  const ppm = 9
  const cw = Math.min(1024, Math.max(64, Math.round(wM * ppm)))
  const ch = Math.min(1024, Math.max(64, Math.round(hM * ppm)))
  const c = document.createElement('canvas')
  c.width = cw
  c.height = ch
  const g = c.getContext('2d')!
  g.fillStyle = base
  g.fillRect(0, 0, cw, ch)
  const floorPx = 3 * ppm
  const winW = 1.7 * ppm
  const winH = 1.6 * ppm
  const stepX = 3 * ppm
  const floors = Math.max(1, Math.round(hM / 3))
  for (let f = 0; f < floors; f++) {
    const yTop = ch - (f + 1) * floorPx
    /* поэтажная линия перекрытия */
    g.fillStyle = 'rgba(0,0,0,0.08)'
    g.fillRect(0, yTop + floorPx - 1.5, cw, 1.5)
    for (let x = 1.2 * ppm; x + winW < cw - 0.6 * ppm; x += stepX) {
      const wy = yTop + (floorPx - winH) / 2
      g.fillStyle = win
      g.fillRect(x, wy, winW, winH)
      /* блик стекла */
      const gl = 0.05 + Math.random() * 0.18
      g.fillStyle = `rgba(255,255,255,${gl.toFixed(2)})`
      g.fillRect(x, wy, winW, winH / 2.2)
    }
  }
  /* цокольный этаж темнее + вход */
  g.fillStyle = 'rgba(0,0,0,0.14)'
  g.fillRect(0, ch - floorPx, cw, floorPx)
  /* лёгкий шум поверхности */
  for (let i = 0; i < cw * ch * 0.002; i++) {
    g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'
    g.fillRect(Math.random() * cw, Math.random() * ch, 3, 3)
  }
  return c
}

function grassCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#6fae5e'
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(20,60,15,0.10)'
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2)
  }
  return c
}

export function Site3D({
  p,
  bld,
  land,
  height = 440,
  shotRef,
}: {
  p: SiteParams3D
  bld: BldGeom[]
  land: LandEl[]
  height?: number
  shotRef?: { current: (() => string) | null }
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let disposed = false
    let cleanup: (() => void) | undefined

    ;(async () => {
      const THREE = await import('three')
      const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js')
      const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js')
      if (disposed || !ref.current) return
      const el = ref.current

      const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      renderer.setSize(el.clientWidth || 800, el.clientHeight || height)
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFSoftShadowMap
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.05
      el.appendChild(renderer.domElement)

      const scene = new THREE.Scene()
      /* градиентное небо */
      const skyC = document.createElement('canvas')
      skyC.width = 4
      skyC.height = 128
      const sg = skyC.getContext('2d')!
      const grad = sg.createLinearGradient(0, 0, 0, 128)
      grad.addColorStop(0, '#79aede')
      grad.addColorStop(0.55, '#bfd8ee')
      grad.addColorStop(1, '#e9f0f5')
      sg.fillStyle = grad
      sg.fillRect(0, 0, 4, 128)
      const skyTex = new THREE.CanvasTexture(skyC)
      skyTex.colorSpace = THREE.SRGBColorSpace
      scene.background = skyTex

      const pmrem = new THREE.PMREMGenerator(renderer)
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture

      const cam = new THREE.PerspectiveCamera(45, (el.clientWidth || 800) / (el.clientHeight || height), 0.1, 5000)
      const rad = Math.max(p.w, p.h)
      cam.position.set(rad * 0.95, rad * 0.8, rad * 0.95)

      const controls = new OrbitControls(cam, renderer.domElement)
      controls.enableDamping = true
      controls.maxPolarAngle = Math.PI / 2.05
      controls.update()

      scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x6a7a5a, 0.9))
      const sun = new THREE.DirectionalLight(0xfff3e0, 2.4)
      sun.position.set(rad * 0.9, rad * 1.5, rad * 0.45)
      sun.castShadow = true
      sun.shadow.mapSize.set(2048, 2048)
      const sc = sun.shadow.camera
      sc.left = -rad
      sc.right = rad
      sc.top = rad
      sc.bottom = -rad
      sc.far = rad * 4
      sun.shadow.bias = -0.0004
      scene.add(sun)

      const cx = p.w / 2
      const cz = p.h / 2

      /* земля с текстурой травы */
      const grassTex = new THREE.CanvasTexture(grassCanvas())
      grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping
      grassTex.repeat.set(p.w / 24, p.h / 24)
      grassTex.colorSpace = THREE.SRGBColorSpace
      const ground = new THREE.Mesh(
        new THREE.BoxGeometry(p.w + 8, 0.6, p.h + 8),
        new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }),
      )
      ground.position.set(0, -0.32, 0)
      ground.receiveShadow = true
      scene.add(ground)

      if (p.setback > 0) {
        const sb = new THREE.Mesh(
          new THREE.BoxGeometry(p.w - p.setback * 2, 0.64, p.h - p.setback * 2),
          new THREE.MeshStandardMaterial({ color: 0xc9cec4, roughness: 1 }),
        )
        sb.position.set(0, -0.28, 0)
        sb.receiveShadow = true
        scene.add(sb)
      }

      /* благоустройство — плоские элементы */
      for (const e of land) {
        if (e.t === 'tree') continue
        const st = LAND_STYLE[e.t]
        if (!st) continue
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(e.w, st.h, e.h),
          new THREE.MeshStandardMaterial({
            color: st.color,
            roughness: e.t === 'water' ? 0.15 : 0.9,
            metalness: e.t === 'water' ? 0.55 : 0,
          }),
        )
        m.position.set(e.x - cx + e.w / 2, st.h / 2 + 0.02, e.y - cz + e.h / 2)
        m.receiveShadow = true
        m.castShadow = e.t === 'play' || e.t === 'sport'
        scene.add(m)

        /* разметка машино-мест */
        if (e.t === 'parking') {
          const line = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, st.h + 0.04, e.h * 0.9),
            new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.8 }),
          )
          line.position.set(e.x - cx + 0.1, st.h / 2 + 0.05, e.y - cz + e.h / 2)
          scene.add(line)
          /* автомобиль на части мест */
          if (Math.random() < 0.55) {
            const col = CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)]
            const car = new THREE.Group()
            const body = new THREE.Mesh(
              new THREE.BoxGeometry(1.75, 0.75, 4.1),
              new THREE.MeshStandardMaterial({ color: col, roughness: 0.35, metalness: 0.5 }),
            )
            body.position.y = 0.55
            body.castShadow = true
            const cab = new THREE.Mesh(
              new THREE.BoxGeometry(1.55, 0.55, 2.1),
              new THREE.MeshStandardMaterial({ color: 0x1d2228, roughness: 0.2, metalness: 0.3 }),
            )
            cab.position.set(0, 1.15, -0.2)
            car.add(body, cab)
            car.position.set(e.x - cx + e.w / 2, st.h, e.y - cz + e.h / 2)
            scene.add(car)
          }
        }
      }

      /* деревья: ствол + крона из двух шаров */
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a5b3f, roughness: 1 })
      const crownMat = new THREE.MeshStandardMaterial({ color: 0x4c9142, roughness: 0.95 })
      const crownMat2 = new THREE.MeshStandardMaterial({ color: 0x5da24e, roughness: 0.95 })
      for (const e of land) {
        if (e.t !== 'tree') continue
        const g = new THREE.Group()
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(e.r * 0.2, e.r * 0.3, 2.8, 6), trunkMat)
        trunk.position.y = 1.4
        trunk.castShadow = true
        const crown = new THREE.Mesh(new THREE.SphereGeometry(e.r, 10, 8), crownMat)
        crown.position.y = 2.8 + e.r * 0.7
        crown.castShadow = true
        const crown2 = new THREE.Mesh(new THREE.SphereGeometry(e.r * 0.62, 8, 6), crownMat2)
        crown2.position.set(e.r * 0.4, 2.8 + e.r * 1.25, e.r * 0.15)
        g.add(trunk, crown, crown2)
        g.position.set(e.x - cx, 0.1, e.y - cz)
        scene.add(g)
      }

      /* здания: фасады с окнами, крыша с парапетом */
      for (const b of bld) {
        const hgt = Math.max(3, b.f * 3)
        const base = b.t === 'tower' ? '#b7bfc9' : '#dcd5c8'
        const win = b.t === 'tower' ? '#22313f' : '#31404f'
        const mkTex = (wM: number) => {
          const t = new THREE.CanvasTexture(facadeCanvas(wM, hgt, base, win))
          t.colorSpace = THREE.SRGBColorSpace
          t.anisotropy = 4
          return t
        }
        const sideD = new THREE.MeshStandardMaterial({ map: mkTex(b.h), roughness: 0.85 })
        const sideW = new THREE.MeshStandardMaterial({ map: mkTex(b.w), roughness: 0.85 })
        const roofM = new THREE.MeshStandardMaterial({ color: 0x8b929b, roughness: 0.95 })
        const under = new THREE.MeshStandardMaterial({ color: 0x777d85, roughness: 1 })
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(b.w, hgt, b.h),
          [sideD, sideD, roofM, under, sideW, sideW],
        )
        body.position.set(b.x - cx + b.w / 2, hgt / 2, b.y - cz + b.h / 2)
        body.castShadow = true
        body.receiveShadow = true
        scene.add(body)
        /* парапет */
        const parapet = new THREE.Mesh(
          new THREE.BoxGeometry(b.w + 0.5, 0.6, b.h + 0.5),
          new THREE.MeshStandardMaterial({ color: 0xaab0b8, roughness: 0.9 }),
        )
        parapet.position.set(body.position.x, hgt + 0.3, body.position.z)
        parapet.castShadow = true
        scene.add(parapet)
        /* техэтаж на крыше у башен */
        if (b.t === 'tower') {
          const tech = new THREE.Mesh(
            new THREE.BoxGeometry(b.w * 0.35, 1.6, b.h * 0.35),
            new THREE.MeshStandardMaterial({ color: 0x9aa1a9, roughness: 0.9 }),
          )
          tech.position.set(body.position.x, hgt + 1.1, body.position.z)
          tech.castShadow = true
          scene.add(tech)
        }
      }

      if (shotRef)
        shotRef.current = () => {
          renderer.render(scene, cam)
          return renderer.domElement.toDataURL('image/png')
        }

      const ro = new ResizeObserver(() => {
        const w = el.clientWidth
        const h = el.clientHeight
        if (!w || !h) return
        cam.aspect = w / h
        cam.updateProjectionMatrix()
        renderer.setSize(w, h)
      })
      ro.observe(el)

      let raf = 0
      const loop = () => {
        if (disposed) return
        controls.update()
        renderer.render(scene, cam)
        raf = requestAnimationFrame(loop)
      }
      loop()

      cleanup = () => {
        ro.disconnect()
        cancelAnimationFrame(raf)
        controls.dispose()
        scene.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.geometry.dispose()
            const m = o.material
            if (Array.isArray(m)) m.forEach((x) => x.dispose())
            else m.dispose()
          }
        })
        pmrem.dispose()
        renderer.dispose()
        renderer.domElement.remove()
        if (shotRef) shotRef.current = null
      }
    })()

    return () => {
      disposed = true
      cleanup?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, bld, land, height])

  return (
    <div
      ref={ref}
      style={{ width: '100%', height }}
      className="overflow-hidden rounded-lg border border-black/10"
    />
  )
}
