import type { DitherMode, InkPalette } from '~/types/editor'

export const EINK_WIDTH = 400
export const EINK_HEIGHT = 300

/** Точні кольори панелі; сцена Konva і експорт використовують саме їх. */
export const INK_RGB = {
  white: [255, 255, 255],
  black: [0, 0, 0],
  red: [255, 0, 0]
} as const

export interface DitherOptions {
  mode: DitherMode
  /** 0..255: поріг для Ч/Б; для палітри з червоним — зсув яскравості (128 = без змін) */
  threshold: number
  palette: InkPalette
}

/** [dx, dy, вага] — ядра розсіювання похибки */
type Kernel = ReadonlyArray<readonly [number, number, number]>

const KERNELS: Record<Exclude<DitherMode, 'none'>, Kernel> = {
  // Floyd–Steinberg: уся похибка, плавні градієнти
  floyd: [
    [1, 0, 7 / 16],
    [-1, 1, 3 / 16], [0, 1, 5 / 16], [1, 1, 1 / 16]
  ],
  // Atkinson: лише 6/8 похибки — більше контрасту, чисті білі ділянки
  atkinson: [
    [1, 0, 1 / 8], [2, 0, 1 / 8],
    [-1, 1, 1 / 8], [0, 1, 1 / 8], [1, 1, 1 / 8],
    [0, 2, 1 / 8]
  ]
}

/**
 * Вписує зображення у 400x300 з обрізанням країв (cover) на білому фоні
 * і повертає піксели для дизерингу.
 */
export function rasterizeCover(img: CanvasImageSource & { width: number; height: number }): ImageData {
  const canvas = document.createElement('canvas')
  canvas.width = EINK_WIDTH
  canvas.height = EINK_HEIGHT
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, EINK_WIDTH, EINK_HEIGHT)

  const scale = Math.max(EINK_WIDTH / img.width, EINK_HEIGHT / img.height)
  const w = img.width * scale
  const h = img.height * scale
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, (EINK_WIDTH - w) / 2, (EINK_HEIGHT - h) / 2, w, h)
  return ctx.getImageData(0, 0, EINK_WIDTH, EINK_HEIGHT)
}

/** Повертає нове ImageData, де кожен піксель — рівно білий, чорний або червоний. */
export function ditherImageData(src: ImageData, opts: DitherOptions): ImageData {
  return opts.palette === 'bw' ? ditherMono(src, opts) : ditherWithRed(src, opts)
}

function ditherMono(src: ImageData, { mode, threshold }: DitherOptions): ImageData {
  const { width, height, data } = src
  const gray = new Float32Array(width * height)
  for (let i = 0; i < gray.length; i++) {
    const o = i * 4
    gray[i] = luminance(data[o]!, data[o + 1]!, data[o + 2]!, data[o + 3]!)
  }

  const kernel = mode === 'none' ? null : KERNELS[mode]
  const out = new ImageData(width, height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const old = gray[i]!
      const ink = old < threshold
      const value = ink ? 0 : 255
      if (kernel) diffuse(gray, width, height, x, y, old - value, kernel)
      writePixel(out.data, i, ink ? INK_RGB.black : INK_RGB.white)
    }
  }
  return out
}

function ditherWithRed(src: ImageData, { mode, threshold }: DitherOptions): ImageData {
  const { width, height, data } = src
  const n = width * height
  const r = new Float32Array(n)
  const g = new Float32Array(n)
  const b = new Float32Array(n)
  const shift = 128 - threshold // повзунок працює як яскравість
  for (let i = 0; i < n; i++) {
    const o = i * 4
    const a = data[o + 3]! / 255
    r[i] = data[o]! * a + 255 * (1 - a) + shift
    g[i] = data[o + 1]! * a + 255 * (1 - a) + shift
    b[i] = data[o + 2]! * a + 255 * (1 - a) + shift
  }

  const palette = [INK_RGB.white, INK_RGB.black, INK_RGB.red]
  const kernel = mode === 'none' ? null : KERNELS[mode]
  const out = new ImageData(width, height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const color = nearest(palette, r[i]!, g[i]!, b[i]!)
      if (kernel) {
        diffuse(r, width, height, x, y, r[i]! - color[0], kernel)
        diffuse(g, width, height, x, y, g[i]! - color[1], kernel)
        diffuse(b, width, height, x, y, b[i]! - color[2], kernel)
      }
      writePixel(out.data, i, color)
    }
  }
  return out
}

function diffuse(buf: Float32Array, width: number, height: number, x: number, y: number, err: number, kernel: Kernel) {
  if (err === 0) return
  for (const [dx, dy, weight] of kernel) {
    const nx = x + dx
    const ny = y + dy
    if (nx < 0 || nx >= width || ny >= height) continue
    const j = ny * width + nx
    // обмежуємо, щоб похибка не "вибухала" на різких краях
    buf[j] = Math.max(-128, Math.min(383, buf[j]! + err * weight))
  }
}

function luminance(r: number, g: number, b: number, a: number): number {
  const alpha = a / 255
  const y = 0.299 * r + 0.587 * g + 0.114 * b
  return y * alpha + 255 * (1 - alpha)
}

function nearest(palette: ReadonlyArray<readonly [number, number, number]>, r: number, g: number, b: number) {
  let best = palette[0]!
  let bestDist = Infinity
  for (const c of palette) {
    const d = (r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2
    if (d < bestDist) { bestDist = d; best = c }
  }
  return best
}

function writePixel(out: Uint8ClampedArray, i: number, [r, g, b]: readonly [number, number, number]) {
  const o = i * 4
  out[o] = r
  out[o + 1] = g
  out[o + 2] = b
  out[o + 3] = 255
}

/** ImageData -> canvas (джерело для Konva.Image). */
export function imageDataToCanvas(imageData: ImageData): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = imageData.width
  canvas.height = imageData.height
  canvas.getContext('2d')!.putImageData(imageData, 0, 0)
  return canvas
}
