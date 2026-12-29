import { useEffect, useRef } from 'react'
import { Minus, Plus } from 'lucide-react'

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
  t: 'slab' | 'tower' | 'office' | 'school' | 'kinder' | 'podium'
  /* башни на стилобате */
  kids?: BldGeom[]
  /* зоны отдыха на кровле стилобата */
  zones?: { x: number; y: number; w: number; h: number }[]
  /* прилегающая территория (школа/детсад) — полигоны внутри участка */
  terr?: [number, number][][]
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

/* детерминированный хеш для вариативности архитектуры */
const bhash = (x: number, y: number, f: number, k = 0) => {
  let h = (Math.round(x) * 73856093) ^ (Math.round(y) * 19349663) ^ (f * 83492791) ^ (k * 2971215073)
  h ^= h >>> 13
  h = Math.imul(h, 0x5bd1e995)
  h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

type FacadeOpts = {
  base: string
  win: string
  style: 'panel' | 'glass' | 'accent'
  accent?: string
  balconies?: boolean
}

/* фасадные текстуры современной архитектуры, генерируются на canvas */
function facadeCanvas(wM: number, hM: number, o: FacadeOpts): HTMLCanvasElement {
  const ppm = 9
  const cw = Math.min(1024, Math.max(64, Math.round(wM * ppm)))
  const ch = Math.min(1024, Math.max(64, Math.round(hM * ppm)))
  const c = document.createElement('canvas')
  c.width = cw
  c.height = ch
  const g = c.getContext('2d')!
  g.fillStyle = o.base
  g.fillRect(0, 0, cw, ch)
  const floorPx = 3 * ppm
  const floors = Math.max(1, Math.round(hM / 3))

  if (o.style === 'glass') {
    /* витражное остекление: сетка панелей с отражениями */
    const paneW = 3 * ppm
    const paneH = floorPx
    const grad = g.createLinearGradient(0, 0, cw, ch)
    grad.addColorStop(0, '#31475c')
    grad.addColorStop(0.5, '#4a6a8a')
    grad.addColorStop(1, '#2b3e52')
    g.fillStyle = grad
    g.fillRect(0, 0, cw, ch)
    for (let y = 0; y < ch; y += paneH)
      for (let x = 0; x < cw; x += paneW) {
        const r = Math.random()
        g.fillStyle = `rgba(255,255,255,${(r < 0.15 ? 0.28 : r * 0.1).toFixed(2)})`
        g.fillRect(x + 1, y + 1, paneW - 2, paneH * 0.45)
      }
    /* моллионы */
    g.strokeStyle = 'rgba(20,28,36,0.85)'
    g.lineWidth = 1.5
    for (let x = 0; x <= cw; x += paneW) {
      g.beginPath()
      g.moveTo(x, 0)
      g.lineTo(x, ch)
      g.stroke()
    }
    for (let y = 0; y <= ch; y += paneH) {
      g.beginPath()
      g.moveTo(0, y)
      g.lineTo(cw, y)
      g.stroke()
    }
  } else {
    /* панельный фасад: окна + лоджии + акцентные панели */
    const winW = 1.7 * ppm
    const winH = 1.6 * ppm
    const stepX = 3 * ppm
    /* вертикальные акцентные зоны */
    if (o.style === 'accent' && o.accent) {
      let ax = cw * 0.08
      while (ax < cw * 0.9) {
        const aw = (4 + Math.random() * 5) * ppm
        g.fillStyle = o.accent
        g.fillRect(ax, 0, Math.min(aw, cw - ax), ch)
        ax += (10 + Math.random() * 14) * ppm
      }
    }
    for (let f = 0; f < floors; f++) {
      const yTop = ch - (f + 1) * floorPx
      g.fillStyle = 'rgba(0,0,0,0.08)'
      g.fillRect(0, yTop + floorPx - 1.5, cw, 1.5)
      let col = 0
      for (let x = 1.2 * ppm; x + winW < cw - 0.6 * ppm; x += stepX, col++) {
        const wy = yTop + (floorPx - winH) / 2
        /* часть модулей — встроенные лоджии */
        if (o.balconies && (col + f) % 3 === 0) {
          g.fillStyle = 'rgba(0,0,0,0.18)'
          g.fillRect(x - 0.4 * ppm, wy - 0.2 * ppm, winW + 0.8 * ppm, winH + 0.4 * ppm)
          g.fillStyle = o.win
          g.fillRect(x - 0.2 * ppm, wy, winW + 0.4 * ppm, winH)
        } else {
          g.fillStyle = o.win
          g.fillRect(x, wy, winW, winH)
          /* плита балкона */
          if (o.balconies) {
            g.fillStyle = 'rgba(255,255,255,0.35)'
            g.fillRect(x - 0.5 * ppm, wy + winH + 0.5, winW + ppm, 1.5)
          }
        }
        const gl = 0.05 + Math.random() * 0.18
        g.fillStyle = `rgba(255,255,255,${gl.toFixed(2)})`
        g.fillRect(x, wy, winW, winH / 2.2)
      }
    }
    /* первый этаж — витринное остекление */
    g.fillStyle = 'rgba(35,48,60,0.85)'
    g.fillRect(0, ch - floorPx, cw, floorPx * 0.8)
    g.fillStyle = 'rgba(255,255,255,0.10)'
    g.fillRect(0, ch - floorPx, cw, floorPx * 0.3)
  }
  /* лёгкий шум поверхности */
  for (let i = 0; i < cw * ch * 0.0015; i++) {
    g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'
    g.fillRect(Math.random() * cw, Math.random() * ch, 3, 3)
  }
  return c
}

/* мягкая контактная тень под объектом — имитация AO без постобработки */
function shadowCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 128
  const g = c.getContext('2d')!
  const rg = g.createRadialGradient(64, 64, 8, 64, 64, 64)
  rg.addColorStop(0, 'rgba(0,0,0,0.46)')
  rg.addColorStop(0.62, 'rgba(0,0,0,0.22)')
  rg.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = rg
  g.fillRect(0, 0, 128, 128)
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
  poly,
  satImg,
  satBox,
}: {
  p: SiteParams3D
  bld: BldGeom[]
  land: LandEl[]
  height?: number
  shotRef?: { current: (() => string) | null }
  /* контур участка в метрах (0..w × 0..h) и спутниковая подложка */
  poly?: [number, number][]
  satImg?: string
  satBox?: { x: number; y: number; w: number; h: number } | null
}) {
  const ref = useRef<HTMLDivElement>(null)
  const zoomFn = useRef<((dir: 1 | -1) => void) | null>(null)

  useEffect(() => {
    let disposed = false
    let cleanup: (() => void) | undefined

    ;(async () => {
      const THREE = await import('three')
      const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js')
      const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js')
      /* постобработка опциональна — падение импорта не ломает 3D;
         ?nofx в адресе отключает её принудительно (диагностика) */
      const noFx = new URLSearchParams(window.location.search).has('nofx')
      let pp: typeof import('postprocessing') | null = null
      if (!noFx)
        try {
          pp = await import('postprocessing')
        } catch (e) {
          console.warn('Site3D: модули постобработки не загружены', e)
        }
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
      controls.enableZoom = true
      controls.zoomSpeed = 1.2
      controls.minDistance = rad * 0.12
      controls.maxDistance = rad * 3.5
      /* не даём камере опуститься к горизонту — иначе здания «висят» в небе */
      controls.maxPolarAngle = Math.PI / 2.6
      controls.minPolarAngle = Math.PI / 18
      /* панорамирование по плоскости земли — цель не уходит в небо */
      controls.screenSpacePanning = false
      controls.update()

      /* экранный зум +/− */
      zoomFn.current = (dir: 1 | -1) => {
        const v = cam.position.clone().sub(controls.target)
        const len = Math.max(
          controls.minDistance,
          Math.min(controls.maxDistance, v.length() * (dir > 0 ? 0.7 : 1.4)),
        )
        cam.position.copy(controls.target).add(v.setLength(len))
        controls.update()
      }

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

      /* туман глубины — земля уходит за горизонт */
      scene.fog = new THREE.Fog(0xdfe9f2, rad * 2.2, rad * 6)

      /* базовая земля до горизонта */
      const grassTex = new THREE.CanvasTexture(grassCanvas())
      grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping
      grassTex.repeat.set((rad * 7) / 24, (rad * 7) / 24)
      grassTex.colorSpace = THREE.SRGBColorSpace
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(rad * 7, rad * 7),
        new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }),
      )
      ground.rotation.x = -Math.PI / 2
      ground.position.y = -0.06
      ground.receiveShadow = true
      scene.add(ground)

      /* площадка участка — только для прямоугольного (без кадастрового контура) */
      if (!poly || poly.length < 3) {
        const slabTex = grassTex.clone()
        slabTex.repeat.set(p.w / 24, p.h / 24)
        const siteSlab = new THREE.Mesh(
          new THREE.BoxGeometry(p.w, 0.5, p.h),
          new THREE.MeshStandardMaterial({ map: slabTex, roughness: 1 }),
        )
        siteSlab.position.set(0, -0.28, 0)
        siteSlab.receiveShadow = true
        scene.add(siteSlab)
      }

      /* спутниковая подложка — регион вокруг участка до горизонта */
      if (satImg) {
        const satTex = await new THREE.TextureLoader().loadAsync(satImg)
        satTex.colorSpace = THREE.SRGBColorSpace
        satTex.anisotropy = 8
        const sw = satBox?.w ?? p.w
        const sh = satBox?.h ?? p.h
        const plane = new THREE.Mesh(
          new THREE.PlaneGeometry(sw, sh),
          new THREE.MeshLambertMaterial({ map: satTex }),
        )
        plane.rotation.x = -Math.PI / 2
        plane.position.set(satBox ? satBox.x + sw / 2 - cx : 0, 0.03, satBox ? satBox.y + sh / 2 - cz : 0)
        plane.receiveShadow = true
        scene.add(plane)
      }

      /* участок по форме кадастрового контура */
      if (poly && poly.length >= 3) {
        const shape = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x, -y)))
        const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: false })
        /* внутри участка — трава, спутник только за границами */
        const gt = new THREE.CanvasTexture(grassCanvas())
        gt.wrapS = gt.wrapT = THREE.RepeatWrapping
        gt.repeat.set(1 / 24, 1 / 24)
        gt.colorSpace = THREE.SRGBColorSpace
        const capMat = new THREE.MeshStandardMaterial({ map: gt, roughness: 1 })
        const wallMat = new THREE.MeshStandardMaterial({ color: 0x8a7a5e, roughness: 1 })
        const slab = new THREE.Mesh(geo, [capMat, wallMat])
        slab.rotation.x = -Math.PI / 2
        slab.position.set(-cx, -0.22, -cz)
        slab.receiveShadow = true
        scene.add(slab)

        /* контур участка */
        const pts = poly.map(([x, y]) => new THREE.Vector3(x - cx, 0.4, y - cz))
        pts.push(pts[0].clone())
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({ color: 0xe84e1b, linewidth: 2 }),
        )
        scene.add(line)
      }

      if (p.setback > 0 && (!poly || poly.length < 3)) {
        const sb = new THREE.Mesh(
          new THREE.BoxGeometry(p.w - p.setback * 2, 0.64, p.h - p.setback * 2),
          new THREE.MeshStandardMaterial({ color: 0xc9cec4, roughness: 1 }),
        )
        sb.position.set(0, -0.28, 0)
        sb.receiveShadow = true
        scene.add(sb)
      }

      /* матрицы инстансинга: объёмные окна, рамы, балконы, фонари */
      const winI: THREE.Matrix4[] = []
      const frmI: THREE.Matrix4[] = []
      const balI: THREE.Matrix4[] = []
      const ralI: THREE.Matrix4[] = []
      const poleI: THREE.Matrix4[] = []
      const headI: THREE.Matrix4[] = []
      const dum = new THREE.Object3D()
      const putM = (arr: THREE.Matrix4[], x: number, y: number, z: number, ry: number) => {
        dum.position.set(x, y, z)
        dum.rotation.set(0, ry, 0)
        dum.updateMatrix()
        arr.push(dum.matrix.clone())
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

        /* уличные фонари вдоль дорожек и проездов */
        if (e.t === 'path' || e.t === 'drive') {
          const horiz = e.w >= e.h
          const n = Math.max(1, Math.floor((horiz ? e.w : e.h) / 14))
          for (let i = 0; i < n; i++) {
            const t = (i + 0.5) / n
            const px = horiz ? e.x - cx + t * e.w : e.x - cx + 0.5
            const pz = horiz ? e.y - cz + 0.5 : e.y - cz + t * e.h
            putM(poleI, px, 3.4, pz, 0)
            putM(headI, px + (horiz ? 0 : 0.55), 6.75, pz + (horiz ? 0.55 : 0), horiz ? 0 : Math.PI / 2)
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

      /* здания: вариативная современная архитектура */
      const roofM = new THREE.MeshStandardMaterial({ color: 0x8b929b, roughness: 0.95 })
      const under = new THREE.MeshStandardMaterial({ color: 0x777d85, roughness: 1 })
      const parapetM = new THREE.MeshStandardMaterial({ color: 0xaab0b8, roughness: 0.9 })
      const corniceM = new THREE.MeshStandardMaterial({ color: 0xe8e3d8, roughness: 0.8 })
      const podiumM = new THREE.MeshStandardMaterial({ color: 0x6d6f75, roughness: 0.85 })
      const ACCENTS = ['#c96f3a', '#3a5a7c', '#7c4a3a', '#4a6b4a']
      /* материалы объёмных деталей фасада */
      const glassM = new THREE.MeshStandardMaterial({
        color: 0x16222e,
        roughness: 0.12,
        metalness: 0.55,
        envMapIntensity: 1.5,
      })
      const frameM = new THREE.MeshStandardMaterial({ color: 0xd9d5cc, roughness: 0.7 })
      const balcM = new THREE.MeshStandardMaterial({ color: 0xc9c4b8, roughness: 0.9 })
      const canopyM = new THREE.MeshStandardMaterial({
        color: 0x2e3338,
        roughness: 0.4,
        metalness: 0.5,
      })

      /* объёмный оконный рельеф на 4 фасадах блока: рама + стеклопакет,
         балконные плиты со стеклянным ограждением для жилых */
      const collectRelief = (
        w: number,
        hgt: number,
        d: number,
        x: number,
        z: number,
        y0: number,
        balcony: boolean,
      ) => {
        const floors = Math.max(1, Math.round(hgt / 3))
        const faces = [
          { len: w, nx: 0, nz: 1, ox: x, oz: z + d / 2, ry: 0 },
          { len: w, nx: 0, nz: -1, ox: x, oz: z - d / 2, ry: Math.PI },
          { len: d, nx: 1, nz: 0, ox: x + w / 2, oz: z, ry: Math.PI / 2 },
          { len: d, nx: -1, nz: 0, ox: x - w / 2, oz: z, ry: -Math.PI / 2 },
        ]
        for (const fc of faces) {
          const tanX = Math.abs(fc.nz)
          const cols = Math.max(0, Math.floor((fc.len - 2.4) / 3))
          for (let fl = 1; fl < floors; fl++) {
            const wy = y0 + fl * 3 + 1.55
            const fy = y0 + fl * 3
            for (let c = 0; c < cols; c++) {
              const off = -fc.len / 2 + 1.2 + c * 3 + 1.5
              const ax = fc.ox + off * tanX
              const az = fc.oz + off * (1 - tanX)
              putM(frmI, ax + fc.nx * 0.07, wy, az + fc.nz * 0.07, fc.ry)
              putM(winI, ax + fc.nx * 0.1, wy, az + fc.nz * 0.1, fc.ry)
              if (balcony && (c + fl) % 3 === 0) {
                putM(balI, ax + fc.nx * 0.62, fy + 0.1, az + fc.nz * 0.62, fc.ry)
                putM(ralI, ax + fc.nx * 1.22, fy + 0.62, az + fc.nz * 1.22, fc.ry)
              }
            }
          }
        }
      }

      const mkFacade = (wM: number, hgt: number, o: FacadeOpts) => {
        const t = new THREE.CanvasTexture(facadeCanvas(wM, hgt, o))
        t.colorSpace = THREE.SRGBColorSpace
        t.anisotropy = 4
        return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 })
      }

      const addBlock = (
        w: number,
        hgt: number,
        d: number,
        x: number,
        z: number,
        y0: number,
        o: FacadeOpts,
      ) => {
        const sideD = mkFacade(d, hgt, o)
        const sideW = mkFacade(w, hgt, o)
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, d), [
          sideD,
          sideD,
          roofM,
          under,
          sideW,
          sideW,
        ])
        m.position.set(x, y0 + hgt / 2, z)
        m.castShadow = true
        m.receiveShadow = true
        scene.add(m)
        const par = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.6, d + 0.5), parapetM)
        par.position.set(x, y0 + hgt + 0.3, z)
        par.castShadow = true
        scene.add(par)
        /* объёмные окна и балконы — на нестеклянных фасадах */
        if (o.style !== 'glass') collectRelief(w, hgt, d, x, z, y0, !!o.balconies)
      }

      const addCornice = (w: number, d: number, x: number, z: number, y: number) => {
        const c = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.45, d + 0.7), corniceM)
        c.position.set(x, y, z)
        c.castShadow = true
        scene.add(c)
      }

      /* контактные тени под зданиями — визуальное «приземление» объектов */
      const shadowTex = new THREE.CanvasTexture(shadowCanvas())
      const shadowM = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      })
      const contactShadow = (x: number, z: number, w: number, d: number, y = 0.1) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w + 7, d + 7), shadowM)
        m.rotation.x = -Math.PI / 2
        m.position.set(x, y, z)
        scene.add(m)
      }

      /* прилегающие территории школы/детсада — озеленённые зоны по форме контура */
      for (const b of bld) {
        for (const pl of b.terr ?? []) {
          if (pl.length < 3) continue
          const sh = new THREE.Shape(pl.map(([px, py]) => new THREE.Vector2(px, -py)))
          const tg = new THREE.ExtrudeGeometry(sh, { depth: 0.32, bevelEnabled: false })
          const m = new THREE.Mesh(
            tg,
            new THREE.MeshStandardMaterial({
              color: b.t === 'school' ? 0x7fae6b : 0xd99136,
              roughness: 1,
            }),
          )
          m.rotation.x = -Math.PI / 2
          m.position.set(-cx, 0, -cz)
          m.receiveShadow = true
          scene.add(m)
        }
      }

      for (const b of bld) {
        /* стилобат с башнями на едином уровне */
        if (b.t === 'podium') {
          const x = b.x - cx + b.w / 2
          const z = b.y - cz + b.h / 2
          contactShadow(x, z, b.w, b.h)
          const podH = Math.max(3, b.f * 3)
          const pod = new THREE.Mesh(new THREE.BoxGeometry(b.w, podH, b.h), podiumM)
          pod.position.set(x, podH / 2, z)
          pod.castShadow = true
          pod.receiveShadow = true
          scene.add(pod)
          /* витринная лента и карниз подиума */
          const strip = new THREE.Mesh(
            new THREE.BoxGeometry(b.w + 0.15, podH * 0.55, b.h + 0.15),
            new THREE.MeshStandardMaterial({ color: 0x2c3a48, roughness: 0.25, metalness: 0.3 }),
          )
          strip.position.set(x, podH * 0.52, z)
          scene.add(strip)
          addCornice(b.w, b.h, x, z, podH + 0.2)
          /* зоны отдыха на кровле подиума */
          for (const z0 of b.zones ?? []) {
            const zm = new THREE.Mesh(
              new THREE.BoxGeometry(z0.w, 0.5, z0.h),
              new THREE.MeshStandardMaterial({ color: 0x5da24e, roughness: 0.95 }),
            )
            zm.position.set(z0.x - cx + z0.w / 2, podH + 0.25, z0.y - cz + z0.h / 2)
            zm.receiveShadow = true
            scene.add(zm)
          }
          /* башни на кровле подиума */
          for (const k of b.kids ?? []) {
            const kx = k.x - cx + k.w / 2
            const kz = k.y - cz + k.h / 2
            contactShadow(kx, kz, k.w, k.h, podH + 0.32)
            const kh = Math.max(3, k.f * 3)
            const kv = bhash(k.x, k.y, k.f)
            addBlock(k.w, kh, k.h, kx, kz, podH, {
              base: k.t === 'office' ? '#3a4f66' : '#b7bfc9',
              win: k.t === 'office' ? '#1c2833' : '#22313f',
              style: kv < 0.5 ? 'glass' : 'accent',
              accent: ACCENTS[Math.floor(kv * ACCENTS.length)],
              balconies: k.t !== 'office',
            })
            if (kv < 0.5) {
              const crown = new THREE.Mesh(
                new THREE.BoxGeometry(k.w * 0.8, 2.2, k.h * 0.8),
                new THREE.MeshStandardMaterial({ color: 0xdfe5ea, roughness: 0.6 }),
              )
              crown.position.set(kx, podH + kh + 1.4, kz)
              crown.castShadow = true
              scene.add(crown)
            }
          }
          /* входная группа стилобата — витражная дверь и козырёк */
          const doorP = new THREE.Mesh(new THREE.BoxGeometry(3.6, podH * 0.62, 0.16), glassM)
          doorP.position.set(x, podH * 0.33, z + b.h / 2 + 0.1)
          scene.add(doorP)
          const canP = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.22, 2.4), canopyM)
          canP.position.set(x, podH * 0.66, z + b.h / 2 + 1.15)
          canP.castShadow = true
          scene.add(canP)
          continue
        }

        const hgt = Math.max(3, b.f * 3)
        const x = b.x - cx + b.w / 2
        const z = b.y - cz + b.h / 2
        contactShadow(x, z, b.w, b.h)
        const v = bhash(b.x, b.y, b.f)
        const v2 = bhash(b.x, b.y, b.f, 1)
        const accent = ACCENTS[Math.floor(v2 * ACCENTS.length)]

        /* школа и детский сад — низкие общественные здания */
        if (b.t === 'school' || b.t === 'kinder') {
          addBlock(b.w, hgt, b.h, x, z, 0, {
            base: b.t === 'school' ? '#d9c391' : '#e0a9b8',
            win: '#2c3d4c',
            style: 'panel',
          })
          addCornice(b.w, b.h, x, z, hgt + 0.1)
          continue
        }

        /* стилобат-подиум под частью зданий */
        let y0 = 0
        if ((b.t === 'tower' && v2 < 0.6) || (b.t === 'slab' && v2 < 0.2)) {
          const pw = b.w + 4
          const pd = b.h + 4
          const ph = 6
          const pod = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), podiumM)
          pod.position.set(x, ph / 2, z)
          pod.castShadow = true
          pod.receiveShadow = true
          scene.add(pod)
          /* витринная лента по периметру подиума */
          const strip = new THREE.Mesh(
            new THREE.BoxGeometry(pw + 0.15, ph * 0.55, pd + 0.15),
            new THREE.MeshStandardMaterial({
              color: 0x2c3a48,
              roughness: 0.25,
              metalness: 0.3,
            }),
          )
          strip.position.set(x, ph * 0.52, z)
          scene.add(strip)
          y0 = ph
        }

        if (b.t === 'tower' || b.t === 'office') {
          const vv = b.t === 'office' ? 0 : v
          if (vv < 0.35) {
            /* витражная башня */
            addBlock(b.w, hgt, b.h, x, z, y0, {
              base: '#3a4f66',
              win: '#1c2833',
              style: 'glass',
            })
            /* светлый венчающий объём */
            const crown = new THREE.Mesh(
              new THREE.BoxGeometry(b.w * 0.8, 2.2, b.h * 0.8),
              new THREE.MeshStandardMaterial({ color: 0xdfe5ea, roughness: 0.6 }),
            )
            crown.position.set(x, y0 + hgt + 1.4, z)
            crown.castShadow = true
            scene.add(crown)
          } else if (v < 0.7 && b.f >= 8) {
            /* ступенчатая башня: верхний объём сужен */
            const hLow = Math.round(hgt * 0.68)
            const hTop = hgt - hLow
            const inset = Math.min(b.w, b.h) * 0.18
            addBlock(b.w, hLow, b.h, x, z, y0, {
              base: '#b7bfc9',
              win: '#22313f',
              style: 'panel',
              balconies: true,
            })
            addCornice(b.w, b.h, x, z, y0 + hLow + 0.2)
            addBlock(
              b.w - inset * 2,
              hTop,
              b.h - inset * 2,
              x,
              z,
              y0 + hLow,
              { base: '#cfd5dc', win: '#22313f', style: 'glass' },
            )
          } else {
            /* башня с акцентными зонами и карнизом */
            addBlock(b.w, hgt, b.h, x, z, y0, {
              base: '#b7bfc9',
              win: '#22313f',
              style: 'accent',
              accent,
              balconies: true,
            })
            addCornice(b.w, b.h, x, z, y0 + hgt * 0.62)
          }
        } else {
          /* секции */
          if (v < 0.32) {
            /* акцентные вертикальные панели + карниз */
            addBlock(b.w, hgt, b.h, x, z, y0, {
              base: '#dcd5c8',
              win: '#31404f',
              style: 'accent',
              accent,
              balconies: true,
            })
            addCornice(b.w, b.h, x, z, y0 + hgt * 0.66)
          } else if (v < 0.6) {
            /* лоджии-рифмы, двухцветный торец */
            addBlock(b.w, hgt, b.h, x, z, y0, {
              base: '#d8d2c6',
              win: '#2c3d4c',
              style: 'panel',
              balconies: true,
            })
          } else if (v < 0.8 && b.f >= 9) {
            /* ступенчатый торец: верхние этажи укорочены */
            const hLow = Math.round(hgt * 0.75)
            const hTop = hgt - hLow
            addBlock(b.w, hLow, b.h, x, z, y0, {
              base: '#dcd5c8',
              win: '#31404f',
              style: 'panel',
              balconies: true,
            })
            addCornice(b.w, b.h, x, z, y0 + hLow + 0.2)
            addBlock(
              b.w * 0.55,
              hTop,
              b.h,
              x + b.w * 0.16,
              z,
              y0 + hLow,
              { base: '#e4ddd0', win: '#31404f', style: 'panel', balconies: true },
            )
          } else {
            addBlock(b.w, hgt, b.h, x, z, y0, {
              base: '#dcd5c8',
              win: '#31404f',
              style: 'panel',
            })
          }
        }

        /* входная группа: витражная дверь + консольный козырёк */
        const faceZ = z + b.h / 2 + (y0 > 0 ? 2.05 : 0.06)
        const door = new THREE.Mesh(new THREE.BoxGeometry(3, 2.9, 0.12), glassM)
        door.position.set(x, 1.5, faceZ)
        scene.add(door)
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.2, 2.2), canopyM)
        canopy.position.set(x, 3.2, faceZ + 1.05)
        canopy.castShadow = true
        scene.add(canopy)

        /* техпомещение / шахта лифта на кровле */
        if (v2 > 0.35) {
          const tech = new THREE.Mesh(
            new THREE.BoxGeometry(
              Math.min(b.w * 0.3, 7),
              1.8,
              Math.min(b.h * 0.4, 6),
            ),
            new THREE.MeshStandardMaterial({ color: 0x9aa1a9, roughness: 0.9 }),
          )
          tech.position.set(
            x + (v - 0.5) * b.w * 0.3,
            y0 + hgt + 0.9,
            z + (v2 - 0.5) * b.h * 0.25,
          )
          tech.castShadow = true
          scene.add(tech)
        }
      }

      /* объёмные детали — инстансингом: один draw call на тип элемента */
      const mkInst = (
        geo: THREE.BufferGeometry,
        mat: THREE.Material,
        list: THREE.Matrix4[],
      ) => {
        if (!list.length) return
        const im = new THREE.InstancedMesh(geo, mat, list.length)
        list.forEach((m, i) => im.setMatrixAt(i, m))
        im.instanceMatrix.needsUpdate = true
        im.castShadow = true
        im.receiveShadow = true
        scene.add(im)
      }
      mkInst(new THREE.BoxGeometry(1.95, 1.85, 0.14), frameM, frmI)
      mkInst(new THREE.BoxGeometry(1.7, 1.6, 0.12), glassM, winI)
      mkInst(new THREE.BoxGeometry(2.6, 0.16, 1.3), balcM, balI)
      mkInst(new THREE.BoxGeometry(2.6, 0.95, 0.06), glassM, ralI)
      mkInst(new THREE.CylinderGeometry(0.07, 0.11, 6.8, 6), canopyM, poleI)
      mkInst(
        new THREE.BoxGeometry(0.36, 0.14, 1.5),
        new THREE.MeshStandardMaterial({
          color: 0x2e3338,
          emissive: 0xffe9b8,
          emissiveIntensity: 0.9,
          roughness: 0.5,
        }),
        headI,
      )

      /* постобработка: ambient occlusion N8AO + MSAA + лёгкая виньетка;
         при любой ошибке пайплайна — прямой рендер без постэффектов */
      let composer: InstanceType<
        typeof import('postprocessing').EffectComposer
      > | null = null
      if (pp)
        try {
          composer = new pp.EffectComposer(renderer, { multisampling: 4 })
          composer.addPass(new pp.RenderPass(scene, cam))
          composer.addPass(
            new pp.EffectPass(
              cam,
              new pp.VignetteEffect({ offset: 0.18, darkness: 0.32 }),
            ),
          )
        } catch (e) {
          console.warn('Site3D: постобработка недоступна', e)
          composer = null
        }
      /* первый кадр через композер проверяем отдельно — если шейдеры не собрались,
         навсегда переключаемся на прямой рендер */
      let composerOK = true
      const renderFrame = () => {
        if (composer && composerOK) {
          try {
            composer.render()
            return
          } catch (e) {
            composerOK = false
            console.warn('Site3D: отключена постобработка', e)
          }
        }
        renderer.render(scene, cam)
      }

      if (shotRef)
        shotRef.current = () => {
          renderFrame()
          return renderer.domElement.toDataURL('image/png')
        }

      const ro = new ResizeObserver(() => {
        const w = el.clientWidth
        const h = el.clientHeight
        if (!w || !h) return
        cam.aspect = w / h
        cam.updateProjectionMatrix()
        renderer.setSize(w, h)
        composer?.setSize(w, h)
      })
      ro.observe(el)

      let raf = 0
      const loop = () => {
        if (disposed) return
        controls.update()
        renderFrame()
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
        composer?.dispose()
        renderer.dispose()
        renderer.domElement.remove()
        if (shotRef) shotRef.current = null
        zoomFn.current = null
      }
    })()

    return () => {
      disposed = true
      cleanup?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, bld, land, height, satImg, satBox, poly])

  return (
    <div
      style={{ width: '100%', height }}
      className="relative overflow-hidden rounded-lg border border-black/10"
    >
      <div ref={ref} style={{ width: '100%', height: '100%' }} />
      <div className="pointer-events-none absolute bottom-2 left-2 rounded-lg border border-black/10 bg-white/80 px-2.5 py-1 text-[11px] text-black/55 backdrop-blur">
        ЛКМ — вращение · ПКМ — сдвиг сцены · колесо — зум
      </div>
      <div className="absolute right-2 top-2 flex flex-col gap-1">
        <button
          type="button"
          onClick={() => zoomFn.current?.(1)}
          title="Приблизить"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-black/10 bg-white/85 text-black/70 backdrop-blur hover:bg-white"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => zoomFn.current?.(-1)}
          title="Отдалить"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-black/10 bg-white/85 text-black/70 backdrop-blur hover:bg-white"
        >
          <Minus className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
