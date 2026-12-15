<script setup lang="ts">
import type { Device } from '~/types/api'
import type { CanvasElement, DrawConfig, EditorTab, ImageConfig, LineElement, TextElement } from '~/types/editor'
import EinkPreview from '~/components/EinkPreview.vue'
import NotesHistory from '~/components/NotesHistory.vue'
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

// ---------------------------------------------------------------- вкладки: нова записка / історія
type View = 'compose' | 'history'
const view = ref<View>(route.query.tab === 'history' ? 'history' : 'compose')
// Історія монтується при першому відкритті й далі лише ховається (зберігає завантажені сторінки)
const historyMounted = ref(view.value === 'history')
const history = ref<InstanceType<typeof NotesHistory> | null>(null)
const notesTotal = ref<number | null>(null)

function setView(next: View) {
  view.value = next
  if (next === 'history') historyMounted.value = true
  // ?tab=history — щоб «Назад» і перезавантаження лишали на тій самій вкладці
  navigateTo({ query: next === 'history' ? { tab: 'history' } : {} }, { replace: true })
}

/** Після відправки: вкладка історії зі свіжою першою сторінкою — нова записка зверху. */
async function showHistoryFromTop() {
  const wasMounted = historyMounted.value
  setView('history')
  window.scrollTo({ top: 0, behavior: 'smooth' })
  if (wasMounted) await history.value?.reload() // інакше перша сторінка завантажиться при монтуванні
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
    void showHistoryFromTop()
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

// ---------------------------------------------------------------- налаштування
const settingsOpen = ref(false)

function onSettingsSaved(updated: Device) {
  device.value = updated
  showToast('success', 'Збережено. Магніт оновить погоду на найближчому синку.')
}

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  loadDevice()
  timer = setInterval(() => {
    loadDevice()
    if (view.value === 'history') history.value?.refresh() // статуси «очікує синку» → «на магніті» → «прочитано»
  }, 60_000)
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
      </div>
    </header>

    <div v-if="loadError" class="page-pad">
      <div class="notice error">{{ loadError }}</div>
      <NuxtLink to="/" class="btn-secondary back">До списку магнітів</NuxtLink>
    </div>

    <template v-else-if="device">
      <DeviceHeader :device="device" @settings="settingsOpen = true" />
      <EnvWidget :device="device" />
    </template>

    <!-- Скелетон шапки статусу: рядок статусу, код, погода, блок BME280 -->
    <div v-else class="header-skeleton" aria-busy="true" aria-label="Завантажуємо магніт">
      <div class="page-pad rows">
        <div class="row">
          <div class="skeleton pill" style="width: 70px" />
          <div class="skeleton line" style="width: 150px" />
        </div>
        <div class="row">
          <div class="skeleton line" style="width: 110px" />
          <div class="skeleton pill" style="width: 150px" />
        </div>
        <div class="skeleton line" style="width: 45%" />
      </div>
      <div class="env skeleton-card">
        <div v-for="i in 3" :key="i" class="env-item">
          <div class="skeleton icon" />
          <div class="lines">
            <div class="skeleton line" style="width: 46px; height: 14px" />
            <div class="skeleton line" style="width: 58px; height: 9px" />
          </div>
        </div>
      </div>
    </div>

    <div v-if="!loadError" class="page-pad">
      <div class="view-tabs" role="tablist" aria-label="Розділи магніта">
        <button role="tab" :aria-selected="view === 'compose'" :class="{ active: view === 'compose' }" @click="setView('compose')">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.12 2.12 0 013 3L7 19l-4 1 1-4z" /></svg>
          Нова записка
        </button>
        <button role="tab" :aria-selected="view === 'history'" :class="{ active: view === 'history' }" @click="setView('history')">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8" /><path d="M3 3v5h5M12 7v5l4 2" /></svg>
          Історія<span v-if="notesTotal" class="count">{{ notesTotal }}</span>
        </button>
      </div>
    </div>

    <NotesHistory
      v-if="!loadError && historyMounted"
      v-show="view === 'history'"
      ref="history"
      :device-id="deviceId"
      @total="n => (notesTotal = n)"
    />

    <!-- v-show, а не v-if: Konva-сцена й незбережена записка живуть, поки дивишся історію -->
    <div v-if="!loadError" v-show="view === 'compose'" class="compose">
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
    </div>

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

.compose { display: flex; flex-direction: column; flex: 1; }

.view-tabs {
  display: flex;
  gap: 4px;
  padding: 4px;
  margin-top: 14px;
  background: var(--sand);
  border-radius: 14px;

  button {
    flex: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 44px;
    border: none;
    border-radius: 11px;
    background: transparent;
    font-family: var(--font-main);
    font-size: 13.5px;
    font-weight: 700;
    color: var(--muted);
    cursor: pointer;
    transition: .15s;
    &.active { background: var(--paper); color: var(--charcoal); box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08); }
  }

  .count {
    min-width: 20px;
    padding: 1px 6px;
    border-radius: 100px;
    font-size: 11px;
    background: var(--terracotta-wash);
    color: var(--terracotta-dark);
  }
}

.header-skeleton {
  padding-top: 2px;
  .rows { display: flex; flex-direction: column; gap: 12px; }
  .row { display: flex; align-items: center; gap: 8px; }
  .env {
    margin: 10px 20px 0;
    border-radius: 16px;
    padding: 12px 10px;
    display: flex;
    gap: 6px;
  }
  .env-item { flex: 1; display: flex; align-items: center; gap: 8px; padding: 2px 6px; }
  .icon { width: 32px; height: 32px; border-radius: 10px; flex-shrink: 0; }
  .lines { display: flex; flex-direction: column; gap: 6px; }
}

.back { margin-top: 12px; }
</style>
