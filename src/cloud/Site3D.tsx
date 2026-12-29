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
  lawn: { color: 0x7cc46a, h: 0.28 },
  path: { color: 0xb9bec4, h: 0.22 },
  drive: { color: 0x84898f, h: 0.2 },
  parking: { color: 0x6e747a, h: 0.22 },
  play: { color: 0xe8a13c, h: 0.5 },
  sport: { color: 0x3f8ef7, h: 0.5 },
  water: { color: 0x4aa3e8, h: 0.55 },
}

export function Site3D({
  p,
  bld,
  land,
  height = 440,
}: {
  p: SiteParams3D
  bld: BldGeom[]
  land: LandEl[]
  height?: number
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let disposed = false
    let cleanup: (() => void) | undefined

    ;(async () => {
      const THREE = await import('three')
      const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js')
      if (disposed || !ref.current) return
      const el = ref.current

      const renderer = new THREE.WebGLRenderer({ antialias: true })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      renderer.setSize(el.clientWidth || 800, el.clientHeight || height)
      el.appendChild(renderer.domElement)

      const scene = new THREE.Scene()
      scene.background = new THREE.Color(0xf4f6f8)
      scene.fog = new THREE.Fog(0xf4f6f8, Math.max(p.w, p.h) * 2.4, Math.max(p.w, p.h) * 5)

      const cam = new THREE.PerspectiveCamera(45, (el.clientWidth || 800) / (el.clientHeight || height), 0.1, 5000)
      const rad = Math.max(p.w, p.h)
      cam.position.set(rad * 0.95, rad * 0.85, rad * 0.95)

      const controls = new OrbitControls(cam, renderer.domElement)
      controls.enableDamping = true
      controls.maxPolarAngle = Math.PI / 2.05
      controls.update()

      scene.add(new THREE.AmbientLight(0xffffff, 0.85))
      const sun = new THREE.DirectionalLight(0xffffff, 1.4)
      sun.position.set(rad, rad * 1.6, rad * 0.5)
      scene.add(sun)

      const cx = p.w / 2
      const cz = p.h / 2

      /* земельный участок */
      const ground = new THREE.Mesh(
        new THREE.BoxGeometry(p.w + 8, 0.6, p.h + 8),
        new THREE.MeshLambertMaterial({ color: 0xd9e2d4 }),
      )
      ground.position.set(0, -0.32, 0)
      scene.add(ground)

      /* линия отступов */
      if (p.setback > 0) {
        const sb = new THREE.Mesh(
          new THREE.BoxGeometry(p.w - p.setback * 2, 0.62, p.h - p.setback * 2),
          new THREE.MeshLambertMaterial({ color: 0xccd6c4 }),
        )
        sb.position.set(0, -0.3, 0)
        scene.add(sb)
      }

      /* благоустройство — плоские элементы */
      for (const e of land) {
        if (e.t === 'tree') continue
        const st = LAND_STYLE[e.t]
        if (!st) continue
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(e.w, st.h, e.h),
          new THREE.MeshLambertMaterial({ color: st.color }),
        )
        m.position.set(e.x - cx + e.w / 2, st.h / 2 + 0.02, e.y - cz + e.h / 2)
        scene.add(m)
      }

      /* деревья: ствол + крона */
      const trunkMat = new THREE.MeshLambertMaterial({ color: 0x8a6b4a })
      const crownMat = new THREE.MeshLambertMaterial({ color: 0x4f9e4a })
      for (const e of land) {
        if (e.t !== 'tree') continue
        const g = new THREE.Group()
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(e.r * 0.22, e.r * 0.3, 2.6, 6), trunkMat)
        trunk.position.y = 1.3
        const crown = new THREE.Mesh(new THREE.SphereGeometry(e.r, 8, 6), crownMat)
        crown.position.y = 2.6 + e.r * 0.75
        g.add(trunk, crown)
        g.position.set(e.x - cx, 0.1, e.y - cz)
        scene.add(g)
      }

      /* здания — этажность * 3 м */
      for (const b of bld) {
        const hgt = Math.max(3, b.f * 3)
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(b.w, hgt, b.h),
          new THREE.MeshLambertMaterial({ color: b.t === 'tower' ? 0x7b61d9 : 0x4c8dff }),
        )
        body.position.set(b.x - cx + b.w / 2, hgt / 2, b.y - cz + b.h / 2)
        scene.add(body)
        const roof = new THREE.Mesh(
          new THREE.BoxGeometry(b.w + 0.6, 0.5, b.h + 0.6),
          new THREE.MeshLambertMaterial({ color: 0xe8ecf2 }),
        )
        roof.position.set(body.position.x, hgt + 0.25, body.position.z)
        scene.add(roof)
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
        renderer.dispose()
        renderer.domElement.remove()
      }
    })()

    return () => {
      disposed = true
      cleanup?.()
    }
  }, [p, bld, land, height])

  return (
    <div
      ref={ref}
      style={{ width: '100%', height }}
      className="overflow-hidden rounded-lg border border-black/10"
    />
  )
}
