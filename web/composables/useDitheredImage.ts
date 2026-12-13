import type { ImageConfig } from '~/types/editor'
import { ditherImageData, imageDataToCanvas, rasterizeCover } from '~/utils/einkDither'

/**
 * Живий дизеринг фото: завантажує файл, вписує в 400x300 (offscreen canvas)
 * і перераховує результат при зміні режиму / порогу / палітри.
 * Повертає canvas, де кожен піксель — рівно білий, чорний або червоний.
 */
export function useDitheredImage(config: ImageConfig) {
  const result = shallowRef<HTMLCanvasElement | null>(null)
  const processing = ref(false)
  const error = ref<string | null>(null)

  let source: ImageData | null = null
  let frame = 0

  function schedule() {
    cancelAnimationFrame(frame)
    if (!source) {
      result.value = null
      return
    }
    processing.value = true
    // не частіше ніж раз на кадр — повзунок порогу лишається плавним
    frame = requestAnimationFrame(() => {
      if (!source) return
      result.value = imageDataToCanvas(
        ditherImageData(source, { mode: config.dithering, threshold: Number(config.threshold), palette: config.palette })
      )
      processing.value = false
    })
  }

  watch(() => config.fileUrl, (url) => {
    source = null
    error.value = null
    if (!url) {
      schedule()
      return
    }
    const img = new Image()
    img.onload = () => {
      if (config.fileUrl !== url) return // встигли вибрати інший файл
      source = rasterizeCover(img)
      schedule()
    }
    img.onerror = () => {
      error.value = 'Не вдалося прочитати зображення'
      schedule()
    }
    img.src = url
  }, { immediate: true })

  watch(() => [config.dithering, config.threshold, config.palette], schedule)

  onUnmounted(() => cancelAnimationFrame(frame))

  return { result, processing, error }
}
