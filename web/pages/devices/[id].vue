<script setup lang="ts">
import type { Device } from '~/types/api'
import type { CanvasElement, DrawConfig, EditorTab, ImageConfig, LineElement, TextElement } from '~/types/editor'
import EinkPreview from '~/components/EinkPreview.vue'
import { errorText } from '~/utils/apiError'
import { bytesToBase64, canvasToChannels } from '~/utils/einkExporter'

const route = useRoute()
const api = useApi()
const deviceId = computed(() => String(route.params.id))

// ---------------------------------------------------------------- пристрій
const device = ref<Device | null>(null)
const loadError = ref<string | null>(null)

async function loadDevice() {
  try {
    device.value = await api.getDevice(deviceId.value)
    loadError.value = null
  } catch (e) {
    if (!device.value) loadError.value = errorText(e)
  }
}

// ---------------------------------------------------------------- редактор
const currentTab = ref<EditorTab>('text')
const elements = ref<CanvasElement[]>([
  { id: 'welcome', type: 'text', text: 'Привіт! Купи каву', font: 'Handwritten', size: 7, color: 'black', x: 30, y: 80 }
])
const selectedId = ref<string | null>('welcome')
const drawConfig = reactive<DrawConfig>({ color: 'black', strokeWidth: 4 })
const imageConfig = reactive<ImageConfig>({ fileUrl: null, dithering: 'floyd', threshold: 128, palette: 'bw' })

const { result: imageCanvas, processing: imageProcessing, error: imageError } = useDitheredImage(imageConfig)

const preview = ref<InstanceType<typeof EinkPreview> | null>(null)

const addTextBlock = () => {
  const el: TextElement = {
    id: crypto.randomUUID(), type: 'text', text: 'Новий текст', font: 'Handwritten', size: 6, color: 'black', x: 60, y: 120
  }
  elements.value.push(el)
  selectedId.value = el.id
}

const addDrawingElement = (el: LineElement) => {
  elements.value.push(el)
  selectedId.value = el.id
}

const deleteSelected = () => {
  if (!selectedId.value) return
  elements.value = elements.value.filter(el => el.id !== selectedId.value)
  selectedId.value = elements.value.at(-1)?.id ?? null
}

const clearDrawing = () => {
  elements.value = elements.value.filter(el => el.type !== 'line')
  if (!elements.value.some(el => el.id === selectedId.value)) selectedId.value = null
}

// ---------------------------------------------------------------- відправка
const sending = ref(false)
const toast = ref<{ kind: 'success' | 'error'; text: string } | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | undefined

function showToast(kind: 'success' | 'error', text: string) {
  toast.value = { kind, text }
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = null), 4000)
}

async function send() {
  if (!preview.value || !device.value || sending.value) return
  sending.value = true
  try {
    const canvas = preview.value.exportCanvas()
    const { black, red } = canvasToChannels(canvas)
    if (!black.some(Boolean) && !red.some(Boolean)) {
      showToast('error', 'Записка порожня — додай текст, малюнок або фото.')
      return
    }
    await api.sendNote(device.value.id, { black_b64: bytesToBase64(black), red_b64: bytesToBase64(red) })
    showToast(
      'success',
      device.value.isOnline
        ? 'Надіслано! Магніт покаже записку на найближчому синку (до 15 хв).'
        : 'Надіслано. Магніт зараз офлайн — покаже, щойно вийде на зв\'язок.'
    )
  } catch (e) {
    showToast('error', errorText(e))
  } finally {
    sending.value = false
  }
}

// ---------------------------------------------------------------- історія / видалення
const historyOpen = ref(false)
const settingsOpen = ref(false)

async function removeDevice() {
  if (!device.value) return
  if (!confirm(`Прибрати «${device.value.name}» з твого акаунту? В інших людей магніт залишиться.`)) return
  try {
    await api.removeDevice(device.value.id)
    await navigateTo('/', { replace: true })
  } catch (e) {
    showToast('error', errorText(e))
  }
}

function onSettingsSaved(updated: Device) {
  device.value = updated
  showToast('success', 'Збережено. Магніт оновить погоду на найближчому синку.')
}

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  loadDevice()
  timer = setInterval(loadDevice, 60_000)
})
onUnmounted(() => {
  clearInterval(timer)
  clearTimeout(toastTimer)
  if (imageConfig.fileUrl) URL.revokeObjectURL(imageConfig.fileUrl)
})
</script>

<template>
  <div class="page">
    <header class="topnav">
      <NuxtLink to="/" class="icon-btn" aria-label="До списку магнітів">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
      </NuxtLink>
      <h1 class="title">{{ device?.name ?? '…' }}</h1>
      <div class="nav-right">
        <BatteryIndicator v-if="device" :level="device.batteryLevel" />
        <button class="icon-btn" aria-label="Історія повідомлень" title="Історія повідомлень" :disabled="!device" @click="historyOpen = true">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8" /><path d="M3 3v5h5M12 7v5l4 2" />
          </svg>
        </button>
      </div>
    </header>

    <div v-if="loadError" class="page-pad">
      <div class="notice error">{{ loadError }}</div>
      <NuxtLink to="/" class="btn-secondary back">До списку магнітів</NuxtLink>
    </div>

    <template v-else-if="device">
      <DeviceHeader :device="device" @remove="removeDevice" @settings="settingsOpen = true" />
      <EnvWidget :device="device" />
    </template>

    <div v-else class="page-pad loading">
      <div class="skeleton" style="height: 22px; width: 60%" />
      <div class="skeleton" style="height: 62px" />
    </div>

    <template v-if="!loadError">
      <EinkPreview
        ref="preview"
        :elements="elements"
        :selected-id="selectedId"
        :current-tab="currentTab"
        :draw-config="drawConfig"
        :image-canvas="imageCanvas"
        @select="id => (selectedId = id)"
        @add-drawing="addDrawingElement"
      />

      <NoteSheet
        v-model:tab="currentTab"
        :elements="elements"
        :selected-id="selectedId"
        :draw-config="drawConfig"
        :image-config="imageConfig"
        :sending="sending"
        :image-processing="imageProcessing"
        :image-error="imageError"
        @add-text="addTextBlock"
        @delete-selected="deleteSelected"
        @clear-drawing="clearDrawing"
        @select="id => (selectedId = id)"
        @send="send"
      />
    </template>

    <NotesHistoryModal
      v-if="device"
      :open="historyOpen"
      :device-id="device.id"
      :device-name="device.name"
      @close="historyOpen = false"
    />

    <DeviceSettingsModal
      v-if="device"
      :open="settingsOpen"
      :device="device"
      @close="settingsOpen = false"
      @saved="onSettingsSaved"
    />

    <Transition name="fade">
      <div v-if="toast" class="toast notice" :class="toast.kind" role="status">{{ toast.text }}</div>
    </Transition>
  </div>
</template>

<style lang="scss" scoped>
.topnav {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 16px 20px 10px;

  .title {
    flex: 1;
    min-width: 0;
    margin: 0;
    font-size: 20px;
    font-weight: 800;
    letter-spacing: -0.02em;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .nav-right { display: flex; align-items: center; gap: 10px; }
  .icon-btn:disabled { opacity: .5; }
}

.loading { display: flex; flex-direction: column; gap: 10px; }
.back { margin-top: 12px; }
</style>
