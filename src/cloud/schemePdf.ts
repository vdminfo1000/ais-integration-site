import { docBounds, parseDxf } from '../scheme/dxf'
import type { CadDoc } from '../scheme/types'

/* ---------- рендер чертежа на канвас (чёрные линии на белом — «печатный» вид) ---------- */

function renderDoc(doc: CadDoc, px: number): HTMLCanvasElement {
  const b = docBounds(doc)
  const bw = b.max.x - b.min.x
  const bh = b.max.y - b.min.y
  const margin = 40
  const k = Math.min((px - margin * 2) / bw, (px - margin * 2) / bh)
  const w = Math.ceil(bw * k) + margin * 2
  const h = Math.ceil(bh * k) + margin * 2
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)
  /* DXF: y вверх → канвас: y вниз — отражение через трансформ */
  ctx.translate(margin - b.min.x * k, h - margin + b.min.y * k)
  ctx.scale(k, -k)
  ctx.strokeStyle = '#111111'
  ctx.fillStyle = '#111111'
  ctx.lineWidth = Math.max(0.6 / k, 0.05)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  const segArc = (cx: number, cy: number, r: number, a1: number, a2: number) => {
    const steps = Math.max(8, Math.ceil(Math.abs(a2 - a1) / 10))
    ctx.beginPath()
    for (let i = 0; i <= steps; i++) {
      const a = ((a1 + ((a2 - a1) * i) / steps) * Math.PI) / 180
      const x = cx + r * Math.cos(a)
      const y = cy + r * Math.sin(a)
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }

  const drawText = (x: number, y: number, hh: number, rot: number, text: string) => {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate((rot * Math.PI) / 180)
    ctx.scale(1, -1)
    ctx.font = `${hh}px Arial, sans-serif`
    ctx.fillText(text, 0, hh * 0.35)
    ctx.restore()
  }

  for (const e of doc.entities) {
    switch (e.kind) {
      case 'line':
        ctx.beginPath()
        ctx.moveTo(e.x1, e.y1)
        ctx.lineTo(e.x2, e.y2)
        ctx.stroke()
        break
      case 'poly':
        if (e.pts.length < 2) break
        ctx.beginPath()
        ctx.moveTo(e.pts[0].x, e.pts[0].y)
        for (const p of e.pts.slice(1)) ctx.lineTo(p.x, p.y)
        if (e.closed) ctx.closePath()
        ctx.stroke()
        break
      case 'circle':
        ctx.beginPath()
        ctx.arc(e.cx, e.cy, e.r, 0, Math.PI * 2)
        ctx.stroke()
        break
      case 'arc':
        segArc(e.cx, e.cy, e.r, e.a1, e.a2)
        break
      case 'ellipse': {
        const rr = Math.hypot(e.mx, e.my)
        const rot = Math.atan2(e.my, e.mx)
        const steps = 48
        ctx.beginPath()
        for (let i = 0; i <= steps; i++) {
          const t = (i / steps) * Math.PI * 2
          const ex = rr * Math.cos(t)
          const ey = rr * e.ratio * Math.sin(t)
          const x = e.cx + ex * Math.cos(rot) - ey * Math.sin(rot)
          const y = e.cy + ex * Math.sin(rot) + ey * Math.cos(rot)
          if (i === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
        break
      }
      case 'text':
        drawText(e.x, e.y, e.h, e.rot, e.text)
        break
      case 'point': {
        const s = Math.max(2 / k, 1)
        ctx.beginPath()
        ctx.moveTo(e.x - s, e.y)
        ctx.lineTo(e.x + s, e.y)
        ctx.moveTo(e.x, e.y - s)
        ctx.lineTo(e.x, e.y + s)
        ctx.stroke()
        break
      }
      case 'dim': {
        const dx = e.x2 - e.x1
        const dy = e.y2 - e.y1
        const l = Math.hypot(dx, dy) || 1
        const nx = -dy / l
        const ny = dx / l
        const d1 = { x: e.x1 + nx * e.off, y: e.y1 + ny * e.off }
        const d2 = { x: e.x2 + nx * e.off, y: e.y2 + ny * e.off }
        ctx.beginPath()
        ctx.moveTo(e.x1, e.y1)
        ctx.lineTo(d1.x, d1.y)
        ctx.moveTo(e.x2, e.y2)
        ctx.lineTo(d2.x, d2.y)
        ctx.moveTo(d1.x, d1.y)
        ctx.lineTo(d2.x, d2.y)
        ctx.stroke()
        const label = e.label ?? Math.round(l).toString()
        drawText(
          (d1.x + d2.x) / 2 - (label.length * e.h) / 4,
          (d1.y + d2.y) / 2 + e.h * 0.6,
          e.h,
          (Math.atan2(dy, dx) * 180) / Math.PI,
          label,
        )
        break
      }
      case 'leader': {
        if (e.pts.length < 2) break
        ctx.beginPath()
        ctx.moveTo(e.pts[0].x, e.pts[0].y)
        for (const p of e.pts.slice(1)) ctx.lineTo(p.x, p.y)
        ctx.stroke()
        const last = e.pts[e.pts.length - 1]
        drawText(last.x + e.h * 0.4, last.y + e.h * 0.5, e.h, 0, e.text)
        break
      }
      case 'dev': {
        ctx.beginPath()
        ctx.moveTo(e.ax, e.ay)
        ctx.lineTo(e.bx, e.by)
        ctx.stroke()
        /* стрелка */
        const dx = e.bx - e.ax
        const dy = e.by - e.ay
        const l = Math.hypot(dx, dy) || 1
        const ux = dx / l
        const uy = dy / l
        const s = e.h * 0.8
        ctx.beginPath()
        ctx.moveTo(e.bx, e.by)
        ctx.lineTo(e.bx - ux * s - uy * s * 0.35, e.by - uy * s + ux * s * 0.35)
        ctx.lineTo(e.bx - ux * s + uy * s * 0.35, e.by - uy * s - ux * s * 0.35)
        ctx.closePath()
        ctx.fill()
        drawText(e.bx + e.h * 0.3, e.by + e.h * 0.5, e.h, 0, e.label)
        break
      }
    }
  }
  return canvas
}

/* ---------- минимальный одностраничный PDF со встроенным JPEG ---------- */

function buildPdf(jpeg: Uint8Array, wPx: number, hPx: number): Blob {
  const pw = (wPx * 72) / 150 /* 150 dpi → points */
  const ph = (hPx * 72) / 150
  const enc = new TextEncoder()
  const parts: Uint8Array[] = []
  const offsets: number[] = []
  let pos = 0
  const push = (s: string | Uint8Array) => {
    const b = typeof s === 'string' ? enc.encode(s) : s
    parts.push(b)
    pos += b.length
  }
  const obj = (n: number, body: string) => {
    offsets[n] = pos
    push(`${n} 0 obj\n${body}\nendobj\n`)
  }

  push('%PDF-1.4\n')
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>')
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>')
  obj(
    3,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw.toFixed(2)} ${ph.toFixed(2)}] ` +
      `/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`,
  )
  offsets[4] = pos
  push(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${wPx} /Height ${hPx} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
  )
  push(jpeg)
  push('\nendstream\nendobj\n')
  const contents = `q ${pw.toFixed(2)} 0 0 ${ph.toFixed(2)} 0 0 cm /Im0 Do Q`
  obj(5, `<< /Length ${contents.length} >>\nstream\n${contents}\nendstream`)

  const xrefPos = pos
  let xref = 'xref\n0 6\n0000000000 65535 f \n'
  for (let i = 1; i <= 5; i++) xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  push(xref)
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`)
  return new Blob(parts as BlobPart[], { type: 'application/pdf' })
}

/* DXF-текст схемы → PDF-блоб для просмотра в <iframe> */
export async function dxfToPdf(dxf: string): Promise<Blob> {
  const doc = parseDxf(dxf)
  const canvas = renderDoc(doc, 3200)
  const jpeg = await new Promise<Uint8Array>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (!b) return reject(new Error('Не удалось сформировать изображение'))
        void b.arrayBuffer().then((ab) => resolve(new Uint8Array(ab)))
      },
      'image/jpeg',
      0.92,
    )
  })
  return buildPdf(jpeg, canvas.width, canvas.height)
}
