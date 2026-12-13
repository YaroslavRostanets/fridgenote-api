import type { NoteBitmaps } from '~/types/api'
import { EINK_HEIGHT, EINK_WIDTH, INK_RGB } from './einkDither'

/** 400 * 300 / 8 — контракт з CLAUDE.md */
export const CHANNEL_BYTES = (EINK_WIDTH * EINK_HEIGHT) / 8 // 15000

type Ink = 'white' | 'black' | 'red'

/**
 * Найближчий колір панелі. Пікселі згладжування тексту/ліній (напр. рожеві краї
 * червоного тексту) потрапляють до того кольору, до якого вони ближчі.
 */
function classify(r: number, g: number, b: number, a: number): Ink {
  const alpha = a / 255
  // композитинг на білому, як на папері
  const R = r * alpha + 255 * (1 - alpha)
  const G = g * alpha + 255 * (1 - alpha)
  const B = b * alpha + 255 * (1 - alpha)
  let best: Ink = 'white'
  let bestDist = Infinity
  for (const ink of ['white', 'black', 'red'] as const) {
    const [cr, cg, cb] = INK_RGB[ink]
    const d = (R - cr) ** 2 + (G - cg) ** 2 + (B - cb) ** 2
    if (d < bestDist) { bestDist = d; best = ink }
  }
  return best
}

/**
 * Розкладає растр 400x300 на два 1-бітні канали:
 * 1 біт на піксель, MSB first (біт 7 — крайній лівий), рядок за рядком.
 */
export function canvasToChannels(canvas: HTMLCanvasElement): { black: Uint8Array; red: Uint8Array } {
  if (canvas.width !== EINK_WIDTH || canvas.height !== EINK_HEIGHT) {
    throw new Error(`Expected ${EINK_WIDTH}x${EINK_HEIGHT} canvas, got ${canvas.width}x${canvas.height}`)
  }
  const { data } = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, EINK_WIDTH, EINK_HEIGHT)
  const black = new Uint8Array(CHANNEL_BYTES)
  const red = new Uint8Array(CHANNEL_BYTES)

  for (let i = 0; i < EINK_WIDTH * EINK_HEIGHT; i++) {
    const o = i * 4
    const ink = classify(data[o]!, data[o + 1]!, data[o + 2]!, data[o + 3]!)
    if (ink === 'white') continue
    const mask = 0x80 >> (i & 7)
    if (ink === 'black') black[i >> 3]! |= mask
    else red[i >> 3]! |= mask
  }
  return { black, red }
}

export function canvasToBitmaps(canvas: HTMLCanvasElement): NoteBitmaps {
  const { black, red } = canvasToChannels(canvas)
  return { black_b64: bytesToBase64(black), red_b64: bytesToBase64(red) }
}

/** Зворотне перетворення — прев'ю нотаток в історії. Червоний має пріоритет. */
export function bitmapsToCanvas(bitmaps: NoteBitmaps): HTMLCanvasElement {
  const black = base64ToBytes(bitmaps.black_b64)
  const red = base64ToBytes(bitmaps.red_b64)
  const canvas = document.createElement('canvas')
  canvas.width = EINK_WIDTH
  canvas.height = EINK_HEIGHT
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(EINK_WIDTH, EINK_HEIGHT)

  for (let i = 0; i < EINK_WIDTH * EINK_HEIGHT; i++) {
    const mask = 0x80 >> (i & 7)
    const byte = i >> 3
    const [r, g, b] = (red[byte]! & mask) ? INK_RGB.red : (black[byte]! & mask) ? INK_RGB.black : INK_RGB.white
    const o = i * 4
    img.data[o] = r
    img.data[o + 1] = g
    img.data[o + 2] = b
    img.data[o + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return btoa(binary)
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}
