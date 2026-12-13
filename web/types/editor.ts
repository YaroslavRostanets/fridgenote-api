/** Типи редактора нотатки (Konva-сцена 400x300). */

export type InkColor = 'black' | 'red'
export type FontKind = 'Handwritten' | 'Round'
export type EditorTab = 'text' | 'draw' | 'image'

export interface TextElement {
  id: string
  type: 'text'
  text: string
  font: FontKind
  /** 1..12, у пікселях: 16 + size * 4 */
  size: number
  color: InkColor
  x: number
  y: number
}

export interface LineElement {
  id: string
  type: 'line'
  /** Відносно (x, y) */
  points: number[]
  strokeWidth: number
  color: InkColor
  x: number
  y: number
}

export type CanvasElement = TextElement | LineElement

export interface DrawConfig {
  color: InkColor
  strokeWidth: number
}

/** none — простий поріг; floyd — Floyd–Steinberg; atkinson — Atkinson. */
export type DitherMode = 'none' | 'floyd' | 'atkinson'
/** bw — лише чорний; bwr — чорний + червоний акцент. */
export type InkPalette = 'bw' | 'bwr'

export interface ImageConfig {
  fileUrl: string | null
  dithering: DitherMode
  /** 0..255, за замовчуванням 128 */
  threshold: number
  palette: InkPalette
}
