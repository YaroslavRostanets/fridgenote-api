<script setup lang="ts">
import Konva from 'konva'
import type { CanvasElement, DrawConfig, EditorTab, LineElement } from '~/types/editor'
import { EINK_HEIGHT, EINK_WIDTH } from '~/utils/einkDither'

const props = defineProps<{
  elements: CanvasElement[]
  selectedId: string | null
  currentTab: EditorTab
  drawConfig: DrawConfig
  /** Вже продизерене фото 400x300 (або null) */
  imageCanvas: HTMLCanvasElement | null
}>()

const emit = defineEmits<{
  select: [id: string | null]
  'add-drawing': [element: LineElement]
}>()

const INK = { black: '#000000', red: '#FF0000' } as const
const SELECTION = '#00A3FF'

const containerRef = ref<HTMLDivElement | null>(null)

let stage: Konva.Stage | null = null
let layer: Konva.Layer | null = null
let imageNode: Konva.Image | null = null

// Кеш створених вузлів Konva
const textNodesMap = new Map<string, Konva.Text>()
const lineNodesMap = new Map<string, Konva.Line>()

// Малювання пензлем
let isDrawing = false
let currentTempLine: Konva.Line | null = null
let currentLinePoints: number[] = []
let startX = 0
let startY = 0

const getFontSize = (size: number) => 16 + Number(size) * 4

// Точний розрахунок координат для тачскріну / мишки: сцена 400x300 масштабована CSS
const getRelativePointerPosition = (evt: MouseEvent | TouchEvent) => {
  if (!containerRef.value) return { x: 0, y: 0 }
  const rect = containerRef.value.getBoundingClientRect()

  let clientX = 0
  let clientY = 0
  if ('touches' in evt && evt.touches.length > 0) {
    clientX = evt.touches[0]!.clientX
    clientY = evt.touches[0]!.clientY
  } else if ('clientX' in evt) {
    clientX = evt.clientX
    clientY = evt.clientY
  }

  return {
    x: (clientX - rect.left) * (EINK_WIDTH / rect.width),
    y: (clientY - rect.top) * (EINK_HEIGHT / rect.height)
  }
}

/** selectedId передається явно: для експорту рендеримо без виділення. */
const renderElements = (selectedId: string | null) => {
  if (!layer) return

  props.elements.forEach((el) => {
    const isSelected = el.id === selectedId

    if (el.type === 'text') {
      let node = textNodesMap.get(el.id)
      if (!node) {
        const created = new Konva.Text({ id: el.id, draggable: true })
        created.on('mousedown touchstart', (e) => {
          e.cancelBubble = true
          emit('select', el.id)
        })
        created.on('dragend', () => {
          el.x = created.x()
          el.y = created.y()
        })
        textNodesMap.set(el.id, created)
        layer!.add(created)
        node = created
      }

      node.setAttrs({
        text: el.text || '',
        x: el.x,
        y: el.y,
        fontSize: getFontSize(el.size),
        fontFamily: el.font === 'Handwritten' ? 'Caveat' : 'Inter',
        fill: INK[el.color],
        draggable: props.currentTab !== 'draw',
        stroke: isSelected ? SELECTION : undefined,
        strokeWidth: isSelected ? 1.5 : 0,
        dash: isSelected ? [4, 4] : undefined
      })
      if (isSelected) node.moveToTop()
    } else {
      let node = lineNodesMap.get(el.id)
      if (!node) {
        const created = new Konva.Line({
          id: el.id,
          lineCap: 'round',
          lineJoin: 'round',
          hitStrokeWidth: Math.max(el.strokeWidth, 16) // легко влучати пальцем у тонку лінію
        })
        created.on('mousedown touchstart', (e) => {
          e.cancelBubble = true
          emit('select', el.id)
        })
        created.on('dragend', () => {
          el.x = created.x()
          el.y = created.y()
        })
        lineNodesMap.set(el.id, created)
        layer!.add(created)
        node = created
      }

      node.setAttrs({
        x: el.x,
        y: el.y,
        points: el.points,
        stroke: INK[el.color],
        strokeWidth: Number(el.strokeWidth),
        draggable: props.currentTab !== 'draw',
        // Блакитне сяйво для виділеного штриха
        shadowColor: isSelected ? SELECTION : undefined,
        shadowBlur: isSelected ? 8 : 0,
        shadowOpacity: isSelected ? 0.9 : 0
      })
      if (isSelected) node.moveToTop()
    }
  })

  // Видалення знищених вузлів
  for (const [id, node] of textNodesMap) {
    if (!props.elements.some(el => el.id === id)) {
      node.destroy()
      textNodesMap.delete(id)
    }
  }
  for (const [id, node] of lineNodesMap) {
    if (!props.elements.some(el => el.id === id)) {
      node.destroy()
      lineNodesMap.delete(id)
    }
  }

  layer.batchDraw()
}

const applyImage = () => {
  if (!imageNode || !layer) return
  imageNode.image(props.imageCanvas ?? undefined)
  imageNode.visible(Boolean(props.imageCanvas))
  layer.batchDraw()
}

onMounted(() => {
  if (!containerRef.value) return

  stage = new Konva.Stage({ container: containerRef.value, width: EINK_WIDTH, height: EINK_HEIGHT })
  // Без згладжування: прев'ю показує реальні пікселі дизерингу
  layer = new Konva.Layer({ imageSmoothingEnabled: false })
  stage.add(layer)

  const bgRect = new Konva.Rect({ width: EINK_WIDTH, height: EINK_HEIGHT, fill: '#FFFFFF' })
  bgRect.on('mousedown touchstart', () => emit('select', null))
  layer.add(bgRect)

  imageNode = new Konva.Image({ x: 0, y: 0, width: EINK_WIDTH, height: EINK_HEIGHT, image: undefined, listening: false })
  layer.add(imageNode)

  const handleStart = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (props.currentTab !== 'draw') return
    isDrawing = true
    const pos = getRelativePointerPosition(e.evt)
    startX = pos.x
    startY = pos.y
    currentLinePoints = [0, 0]
    currentTempLine = new Konva.Line({
      x: startX,
      y: startY,
      points: currentLinePoints,
      stroke: INK[props.drawConfig.color],
      strokeWidth: Number(props.drawConfig.strokeWidth),
      lineCap: 'round',
      lineJoin: 'round'
    })
    layer!.add(currentTempLine)
  }

  const handleMove = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (!isDrawing || !currentTempLine) return
    const pos = getRelativePointerPosition(e.evt)
    currentLinePoints.push(pos.x - startX, pos.y - startY)
    currentTempLine.points(currentLinePoints)
    layer!.batchDraw()
  }

  const handleEnd = () => {
    if (!isDrawing || !currentTempLine) return
    isDrawing = false
    currentTempLine.destroy()
    currentTempLine = null

    if (currentLinePoints.length > 2) {
      emit('add-drawing', {
        id: crypto.randomUUID(),
        type: 'line',
        x: startX,
        y: startY,
        points: currentLinePoints,
        color: props.drawConfig.color,
        strokeWidth: Number(props.drawConfig.strokeWidth)
      })
    }
  }

  stage.on('mousedown touchstart', handleStart)
  stage.on('mousemove touchmove', handleMove)
  stage.on('mouseup touchend', handleEnd)

  applyImage()
  renderElements(props.selectedId)
  document.fonts?.ready.then(() => layer?.batchDraw())
})

watch([() => props.elements, () => props.selectedId, () => props.currentTab], () => {
  renderElements(props.selectedId)
}, { deep: true })

watch(() => props.imageCanvas, applyImage)

onUnmounted(() => stage?.destroy())

/**
 * Растр 400x300 рівно так, як його побачить магніт:
 * без блакитної рамки / сяйва виділення (тимчасово знімаємо і повертаємо).
 */
function exportCanvas(): HTMLCanvasElement {
  if (!stage || !layer) throw new Error('Preview is not ready')
  renderElements(null)
  layer.draw()
  const canvas = stage.toCanvas({ pixelRatio: 1, x: 0, y: 0, width: EINK_WIDTH, height: EINK_HEIGHT })
  renderElements(props.selectedId)
  return canvas
}

defineExpose({ exportCanvas })
</script>

<template>
  <div class="preview-wrap">
    <div class="preview-label">
      <span>Так побачить магніт</span>
      <span class="live"><span class="dot" />400×300 · 3 кольори</span>
    </div>

    <div class="oak-frame">
      <div class="eink-screen">
        <div ref="containerRef" class="konva-holder" :class="{ drawing: currentTab === 'draw' }" />
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.preview-wrap {
  padding: 18px 20px 8px;

  .preview-label {
    display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px;
    span { font-size: 13px; font-weight: 600; color: var(--charcoal-soft); }
    .live { font-size: 11px; font-weight: 700; color: var(--terracotta-dark); display: flex; align-items: center; gap: 4px;
      .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--terracotta); box-shadow: 0 0 0 3px #D9534F2A; }
    }
  }

  .oak-frame {
    position: relative; aspect-ratio: 4/3; width: 100%; border-radius: 14px; padding: 16px;
    display: flex; align-items: center; justify-content: center;
    background: repeating-linear-gradient(100deg, rgba(90,58,26,0.10) 0px, rgba(90,58,26,0.10) 1px, transparent 2px, transparent 7px), repeating-linear-gradient(96deg, rgba(255,235,205,0.18) 0px, rgba(255,235,205,0.18) 2px, transparent 3px, transparent 11px), linear-gradient(155deg, var(--oak-1) 0%, var(--oak-2) 38%, var(--oak-3) 72%, var(--oak-4) 100%);
    box-shadow: var(--shadow), inset 0 2px 3px rgba(255,240,215,0.5), inset 0 -3px 6px rgba(60,35,10,0.35);
    &::before { content: ""; position: absolute; inset: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1px rgba(60,35,10,0.45), inset 0 2px 4px rgba(0,0,0,0.25); pointer-events: none; }
  }

  .eink-screen {
    position: relative;
    width: 100%; max-width: 400px; aspect-ratio: 4/3;
    background: #FCFCFA; border-radius: 3px; overflow: hidden;
    box-shadow: inset 0 0 14px rgba(0,0,0,0.06);

    .konva-holder {
      width: 100%; height: 100%;
      touch-action: none; /* не скролимо сторінку під час малювання */
      &.drawing { cursor: crosshair; }

      :deep(.konvajs-content) {
        width: 100% !important; height: 100% !important;
        canvas { width: 100% !important; height: 100% !important; display: block; }
      }
    }

    &::after {
      content: ""; position: absolute; inset: 0;
      background-image: radial-gradient(rgba(0,0,0,0.025) 1px, transparent 1px);
      background-size: 3px 3px; mix-blend-mode: multiply;
      pointer-events: none;
    }
  }
}
</style>
