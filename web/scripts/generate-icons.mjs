// Генерує PNG-іконки PWA (public/icons/*) без залежностей: дерев'яна рамка магніта,
// E-Ink екран і червоне серце. Запуск: node scripts/generate-icons.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const OUT = new URL('../public/icons/', import.meta.url)

const OAK_LIGHT = [0xe3, 0xc2, 0x96]
const OAK_DARK = [0x7c, 0x57, 0x2f]
const SCREEN = [0xfc, 0xfc, 0xfa]
const INK = [0x1a, 0x1a, 0x1a]
const RED = [0xc2, 0x3b, 0x33]

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)

/** Чи всередині заокругленого прямокутника (координати 0..1). */
function inRoundRect(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false
  const cx = Math.min(Math.max(x, x0 + r), x1 - r)
  const cy = Math.min(Math.max(y, y0 + r), y1 - r)
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r
}

/** Серце: (u² + v² − 1)³ − u²·v³ ≤ 0, центр (cx, cy), розмір s. */
function inHeart(x, y, cx, cy, s) {
  const u = (x - cx) / s
  const v = -(y - cy) / s + 0.15
  const a = u * u + v * v - 1
  return a * a * a - u * u * v * v * v <= 0
}

/** Колір пікселя (RGBA) у точці (x, y) ∈ [0,1]². maskable — фон на весь квадрат, малюнок у safe zone. */
function shade(x, y, maskable) {
  const frame = maskable ? [0, 0, 1, 1, 0] : [0.04, 0.04, 0.96, 0.96, 0.2]
  if (!inRoundRect(x, y, ...frame)) return null
  const m = maskable ? 0.22 : 0.15 // відступ екрана від краю
  const screen = [m, m + 0.06, 1 - m, 1 - m - 0.06]
  if (inRoundRect(x, y, ...screen, 0.025)) {
    if (inHeart(x, y, 0.5, 0.47, maskable ? 0.15 : 0.19)) return [...RED, 255]
    // дві «рукописні» лінії під серцем
    const lineY = maskable ? 0.66 : 0.71
    if (inRoundRect(x, y, 0.36, lineY, 0.64, lineY + 0.022, 0.011)) return [...INK, 255]
    return [...SCREEN, 255]
  }
  // тонка тінь навколо екрана
  if (inRoundRect(x, y, screen[0] - 0.008, screen[1] - 0.008, screen[2] + 0.008, screen[3] + 0.008, 0.03)) {
    return [...mix(OAK_DARK, INK, 0.3), 255]
  }
  return [...mix(OAK_LIGHT, OAK_DARK, Math.min(1, (x + y) / 2 * 1.1)), 255]
}

function render(size, maskable) {
  const SS = 4 // суперсемплінг для згладжених країв
  const rgba = Buffer.alloc(size * size * 4)
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const c = shade((px + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size, maskable)
          if (!c) continue
          r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; a += c[3]
        }
      }
      const o = (py * size + px) * 4
      if (a > 0) {
        rgba[o] = Math.round(r / a); rgba[o + 1] = Math.round(g / a); rgba[o + 2] = Math.round(b / a)
      }
      rgba[o + 3] = Math.round(a / (SS * SS))
    }
  }
  return encodePng(size, size, rgba)
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(buf) {
  let c = 0xffffffff
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}
function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8; ihdr[9] = 6 // 8 біт, RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

mkdirSync(OUT, { recursive: true })
const icons = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['icon-maskable-192.png', 192, true],
  ['icon-maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, true] // iOS сам заокруглює кути — фон на весь квадрат
]
for (const [name, size, maskable] of icons) {
  writeFileSync(new URL(name, OUT), render(size, maskable))
  console.log('icons/' + name)
}
