import { useRef, type MouseEvent, type ReactNode } from 'react'

interface Tilt3DProps {
  children: ReactNode
  className?: string
  maxTilt?: number
  glareTone?: 'light' | 'dark'
}

export function Tilt3D({
  children,
  className = '',
  maxTilt = 6.5,
  glareTone = 'light',
}: Tilt3DProps) {
  const ref = useRef<HTMLDivElement | null>(null)

  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    const el = ref.current
    if (!el) return

    const rect = el.getBoundingClientRect()
    const px = (event.clientX - rect.left) / rect.width
    const py = (event.clientY - rect.top) / rect.height

    const rotateY = (px - 0.5) * (maxTilt * 2)
    const rotateX = (0.5 - py) * (maxTilt * 2)
    const shadowX = (0.5 - px) * 26
    const shadowY = (0.5 - py) * 26 + 18

    el.style.setProperty('--rx', `${rotateX.toFixed(2)}deg`)
    el.style.setProperty('--ry', `${rotateY.toFixed(2)}deg`)
    el.style.setProperty('--sx', `${shadowX.toFixed(1)}px`)
    el.style.setProperty('--sy', `${shadowY.toFixed(1)}px`)
    el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`)
    el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`)
    el.style.setProperty('--glare-opacity', '1')
    el.style.setProperty('--lift-scale', '1.022')
  }

  const handleMouseLeave = () => {
    const el = ref.current
    if (!el) return

    el.style.setProperty('--rx', '0deg')
    el.style.setProperty('--ry', '0deg')
    el.style.setProperty('--sx', '0px')
    el.style.setProperty('--sy', '18px')
    el.style.setProperty('--glare-opacity', '0')
    el.style.setProperty('--lift-scale', '1')
  }

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`tilt-3d ${
        glareTone === 'dark' ? 'tilt-3d-dark' : 'tilt-3d-light'
      } ${className}`}
    >
      <div className="tilt-3d-inner">{children}</div>
      <div aria-hidden="true" className="tilt-3d-glare" />
    </div>
  )
}
