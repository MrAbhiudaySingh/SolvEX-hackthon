import { useEffect, useId, useRef, useState } from 'react'

/*
 * Liquid Glass surface for the functional layer (bars, tab bar, sidebar).
 * Everywhere: translucent fill, rim light, specular edges and a pointer highlight (styles.css .glass).
 * Chromium: the backdrop is also bent at the edges through an SVG displacement map sized to the element,
 * so content refracts under the glass like a lens instead of only blurring.
 */
const lensOK = typeof window !== 'undefined'
  && !!navigator.userAgentData?.brands?.some((b) => /Chrom/i.test(b.brand))
  && !matchMedia('(prefers-reduced-transparency: reduce)').matches
  && !matchMedia('(prefers-contrast: more)').matches

function displacementMap(w, h, r, edge) {
  const inner = Math.max(0, r - edge)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
    + '<defs><linearGradient id="x" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#f00"/></linearGradient>'
    + '<linearGradient id="y" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#0f0"/></linearGradient>'
    + `<filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${(edge / 2.2).toFixed(1)}"/></filter></defs>`
    + `<rect width="${w}" height="${h}" fill="#000"/>`
    + `<rect width="${w}" height="${h}" rx="${r}" fill="url(#x)"/>`
    + `<rect width="${w}" height="${h}" rx="${r}" fill="url(#y)" style="mix-blend-mode:screen"/>`
    + `<rect x="${edge}" y="${edge}" width="${w - 2 * edge}" height="${h - 2 * edge}" rx="${inner}" fill="#808000" filter="url(#b)"/>`
    + '</svg>'
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}

export default function Glass({ as: Tag = 'div', className = '', radius = 28, strength = 26, children, ...rest }) {
  const ref = useRef(null)
  const id = 'lens' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const [size, setSize] = useState(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const move = (e) => {
      const b = el.getBoundingClientRect()
      el.style.setProperty('--gx', `${e.clientX - b.left}px`)
      el.style.setProperty('--gy', `${e.clientY - b.top}px`)
    }
    el.addEventListener('pointermove', move)
    let ro
    if (lensOK) {
      ro = new ResizeObserver(([entry]) => {
        const { width, height } = entry.contentRect
        const b = entry.borderBoxSize?.[0]
        setSize({ w: Math.round(b?.inlineSize || width), h: Math.round(b?.blockSize || height) })
      })
      ro.observe(el)
    }
    return () => { el.removeEventListener('pointermove', move); ro?.disconnect() }
  }, [])

  const lens = lensOK && size && size.w > 0 && size.h > 0
  const r = Math.min(radius, size ? size.h / 2 : radius, size ? size.w / 2 : radius)
  const edge = size ? Math.max(6, Math.min(18, Math.round(Math.min(size.w, size.h) * 0.28))) : 0

  return (
    <Tag ref={ref} className={'glass ' + className} data-lens={lens ? '' : undefined}
      style={lens ? { '--lens': `url(#${id})` } : undefined} {...rest}>
      {lens && (
        <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
          <filter id={id} x="0" y="0" width={size.w} height={size.h} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feImage href={displacementMap(size.w, size.h, r, edge)} x="0" y="0" width={size.w} height={size.h} preserveAspectRatio="none" result="map" />
            <feDisplacementMap in="SourceGraphic" in2="map" scale={-strength} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>
      )}
      {children}
    </Tag>
  )
}
