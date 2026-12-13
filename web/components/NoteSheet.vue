<script setup lang="ts">
import type { CanvasElement, DitherMode, DrawConfig, EditorTab, ImageConfig, InkPalette, TextElement } from '~/types/editor'

// drawConfig / imageConfig / елементи — реактивні об'єкти сторінки; панель змінює їх напряму
const props = defineProps<{
  elements: CanvasElement[]
  selectedId: string | null
  drawConfig: DrawConfig
  imageConfig: ImageConfig
  tab: EditorTab
  sending?: boolean
  imageProcessing?: boolean
  imageError?: string | null
}>()

const emit = defineEmits<{
  'update:tab': [tab: EditorTab]
  'add-text': []
  'delete-selected': []
  'clear-drawing': []
  select: [id: string | null]
  send: []
}>()

const TABS: Array<{ id: EditorTab; label: string }> = [
  { id: 'text', label: 'Текст' },
  { id: 'draw', label: 'Малювання' },
  { id: 'image', label: 'Фото' }
]

const DITHER_MODES: Array<{ id: DitherMode; label: string; hint: string }> = [
  { id: 'none', label: 'Без дизерингу', hint: 'Простий поріг Ч/Б — для логотипів, схем і тексту.' },
  { id: 'floyd', label: 'Floyd–Steinberg', hint: 'Класичне зерно — для портретів і фото.' },
  { id: 'atkinson', label: 'Atkinson', hint: 'Висококонтрастний — особливо гарно на E-Ink.' }
]

const PALETTES: Array<{ id: InkPalette; label: string }> = [
  { id: 'bw', label: 'Тільки Ч/Б' },
  { id: 'bwr', label: 'Ч/Б + червоний' }
]

const textElements = computed(() => props.elements.filter((el): el is TextElement => el.type === 'text'))
const hasLines = computed(() => props.elements.some(el => el.type === 'line'))
const activeText = computed(() => textElements.value.find(el => el.id === props.selectedId) ?? null)
const lineSelected = computed(() => props.elements.some(el => el.id === props.selectedId && el.type === 'line'))
const activeModeHint = computed(() => DITHER_MODES.find(m => m.id === props.imageConfig.dithering)?.hint)

const handleFileUpload = (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (props.imageConfig.fileUrl) URL.revokeObjectURL(props.imageConfig.fileUrl)
  props.imageConfig.fileUrl = URL.createObjectURL(file)
  input.value = '' // дозволяє вибрати той самий файл ще раз
}

const removeImage = () => {
  if (props.imageConfig.fileUrl) URL.revokeObjectURL(props.imageConfig.fileUrl)
  props.imageConfig.fileUrl = null
}

const chipLabel = (el: TextElement) => (el.text ? el.text.slice(0, 8) + (el.text.length > 8 ? '…' : '') : 'Порожній')
</script>

<template>
  <div class="sheet">
    <div class="grabber" />

    <!-- Вкладки -->
    <div class="segmented">
      <button
        v-for="t in TABS"
        :key="t.id"
        :class="{ active: tab === t.id }"
        @click="emit('update:tab', t.id)"
      >
        {{ t.label }}
      </button>
    </div>

    <!-- 1. ТЕКСТ -->
    <div v-if="tab === 'text'" class="tab-content">
      <div class="elements-bar">
        <span class="field-label" style="margin:0;">Шари:</span>
        <div class="element-chips">
          <button
            v-for="el in textElements"
            :key="el.id"
            class="elem-chip"
            :class="{ active: el.id === selectedId }"
            @click="emit('select', el.id)"
          >
            {{ chipLabel(el) }}
          </button>
          <button class="add-btn" @click="emit('add-text')">+ Текст</button>
        </div>
      </div>

      <div v-if="activeText" class="text-input">
        <div class="input-header">
          <span class="field-label">Текстовий блок</span>
          <button class="delete-btn" @click="emit('delete-selected')">Видалити</button>
        </div>

        <textarea v-model="activeText.text" placeholder="Напишіть щось..." />

        <div class="input-controls">
          <div class="font-chips">
            <span class="chip handwritten" :class="{ active: activeText.font === 'Handwritten' }" @click="activeText.font = 'Handwritten'">Handwritten</span>
            <span class="chip" :class="{ active: activeText.font === 'Round' }" @click="activeText.font = 'Round'">Round</span>
          </div>

          <div class="color-picker">
            <div class="color-swatch black" :class="{ active: activeText.color === 'black' }" @click="activeText.color = 'black'" />
            <div class="color-swatch red" :class="{ active: activeText.color === 'red' }" @click="activeText.color = 'red'" />
          </div>
        </div>

        <div class="size-control">
          <span class="size-icon small">A</span>
          <input v-model.number="activeText.size" type="range" min="1" max="12">
          <span class="size-icon large">A</span>
        </div>
      </div>

      <div v-else class="empty-selection">
        Натисніть на текст на екрані або додайте новий кнопкою "+ Текст".
      </div>
    </div>

    <!-- 2. МАЛЮВАННЯ -->
    <div v-else-if="tab === 'draw'" class="tab-content">
      <p class="field-label">Інструмент "Пензель"</p>

      <div class="draw-controls">
        <div class="control-row">
          <span>Колір чорнила:</span>
          <div class="color-picker">
            <div class="color-swatch black" :class="{ active: drawConfig.color === 'black' }" @click="drawConfig.color = 'black'" />
            <div class="color-swatch red" :class="{ active: drawConfig.color === 'red' }" @click="drawConfig.color = 'red'" />
          </div>
        </div>

        <div class="control-row" style="margin-top: 12px;">
          <span>Товщина ліній:</span>
          <div class="size-control" style="flex:1; margin-left: 10px;">
            <input v-model.number="drawConfig.strokeWidth" type="range" min="1" max="10">
          </div>
        </div>
      </div>

      <div v-if="hasLines" class="row-actions">
        <button v-if="lineSelected" class="link-btn" @click="emit('delete-selected')">Видалити виділений штрих</button>
        <button class="link-btn" @click="emit('clear-drawing')">Стерти весь малюнок</button>
      </div>

      <p class="hint">Малюйте пальцем або мишкою прямо по екрану магніту вище.</p>
    </div>

    <!-- 3. ФОТО -->
    <div v-else class="tab-content">
      <p class="field-label">Завантаження файлу</p>
      <div class="upload-zone" :class="{ 'has-file': imageConfig.fileUrl }">
        <input id="file-upload" type="file" accept="image/*" hidden @change="handleFileUpload">
        <label for="file-upload" class="upload-btn">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12" /></svg>
          {{ imageConfig.fileUrl ? 'Змінити зображення' : 'Вибрати фото' }}
        </label>
        <button v-if="imageConfig.fileUrl" class="link-btn remove" @click="removeImage">Прибрати фото</button>
      </div>

      <div v-if="imageError" class="notice error">{{ imageError }}</div>

      <div v-if="imageConfig.fileUrl" class="dither-settings">
        <p class="field-label">Обробка</p>
        <div class="segmented options">
          <button
            v-for="m in DITHER_MODES"
            :key="m.id"
            :class="{ active: imageConfig.dithering === m.id }"
            @click="imageConfig.dithering = m.id"
          >
            {{ m.label }}
          </button>
        </div>
        <p class="mode-hint">{{ activeModeHint }}</p>

        <div class="control-row slider-row">
          <span>{{ imageConfig.palette === 'bw' ? 'Поріг' : 'Яскравість' }}</span>
          <div class="size-control">
            <span class="size-icon small">☾</span>
            <input v-model.number="imageConfig.threshold" type="range" min="0" max="255">
            <span class="size-icon large">☀</span>
          </div>
          <span class="value">{{ imageConfig.threshold }}</span>
        </div>

        <p class="field-label" style="margin-top: 12px;">Палітра</p>
        <div class="segmented options">
          <button
            v-for="p in PALETTES"
            :key="p.id"
            :class="{ active: imageConfig.palette === p.id }"
            @click="imageConfig.palette = p.id"
          >
            {{ p.label }}
          </button>
        </div>
        <p v-if="imageProcessing" class="mode-hint">Обробляємо…</p>
      </div>
    </div>

    <button class="cta" :disabled="sending" @click="emit('send')">
      <span v-if="sending" class="spinner" />
      {{ sending ? 'Надсилаємо…' : 'Відправити на магніт' }}
    </button>
  </div>
</template>

<style lang="scss" scoped>
.sheet {
  margin-top: auto; background: var(--paper); border-top-left-radius: 28px; border-top-right-radius: 28px; box-shadow: 0 -10px 30px rgba(40,30,15,0.08); padding: 12px 20px calc(22px + env(safe-area-inset-bottom)); border-top: 1px solid var(--line); display: flex; flex-direction: column;
  .grabber { width: 38px; height: 4px; border-radius: 4px; background: var(--line); margin: 0 auto 14px; }

  .segmented {
    display: flex; background: var(--sand); border-radius: 12px; padding: 4px; gap: 4px; margin-bottom: 12px;
    button { flex: 1; border: none; background: transparent; padding: 9px 4px; font-family: var(--font-main); font-size: 13px; font-weight: 600; color: var(--muted); border-radius: 9px; cursor: pointer; transition: .15s;
      &.active { background: var(--paper); color: var(--charcoal); box-shadow: 0 2px 6px rgba(0,0,0,0.08); }
    }
    &.options { margin-bottom: 6px; button { font-size: 12px; } }
  }

  .field-label { font-size: 12px; font-weight: 700; color: var(--charcoal-soft); text-transform: uppercase; letter-spacing: .05em; margin: 0 0 8px; }
  .hint { font-size: 12px; color: var(--muted); text-align: center; margin-top: 12px; }
  .mode-hint { font-size: 12px; color: var(--muted); margin: 0 0 10px; }

  .elements-bar {
    display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px;
    .element-chips { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; &::-webkit-scrollbar { display: none; } }
    .elem-chip {
      font-size: 12px; font-weight: 600; padding: 5px 10px; border-radius: 8px; border: 1px solid var(--line); background: var(--sand); color: var(--charcoal-soft); cursor: pointer; white-space: nowrap;
      &.active { background: #E6F6FF; border-color: #00A3FF; color: #0072B3; } /* Блакитний колір активного шару */
    }
    .add-btn { font-size: 12px; font-weight: 700; padding: 5px 10px; border-radius: 8px; border: none; background: var(--charcoal); color: #fff; cursor: pointer; white-space: nowrap; }
  }

  .empty-selection { padding: 18px; text-align: center; color: var(--muted); font-size: 13px; background: var(--sand); border-radius: 12px; border: 1px dashed var(--line); }

  .text-input, .draw-controls {
    background: var(--sand); border: 1px solid var(--line); border-radius: 14px; padding: 12px; margin-bottom: 8px;
    .input-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; .delete-btn { font-size: 11px; font-weight: 700; color: var(--terracotta-dark); border: none; background: transparent; cursor: pointer; } }
    textarea { width: 100%; border: none; background: transparent; resize: none; font-family: var(--font-main); font-size: 14px; color: var(--charcoal); outline: none; min-height: 48px; line-height: 1.4; &::placeholder { color: var(--muted); } }
  }

  .control-row { display: flex; align-items: center; justify-content: space-between; font-size: 13px; font-weight: 600; color: var(--charcoal-soft); }

  .slider-row {
    gap: 10px;
    .size-control { flex: 1; }
    .value { width: 30px; text-align: right; font-variant-numeric: tabular-nums; color: var(--charcoal); }
  }

  .row-actions { display: flex; justify-content: space-between; gap: 10px; margin-top: 4px; }

  .link-btn {
    border: none; background: none; padding: 4px 0; font-size: 12px; font-weight: 700; color: var(--terracotta-dark); cursor: pointer;
    &.remove { display: block; margin: 8px auto 0; }
  }

  .input-controls {
    display: flex; align-items: center; justify-content: space-between; padding-top: 10px; border-top: 1px solid var(--line); margin-bottom: 10px;
    .font-chips { display: flex; gap: 6px; }
    .chip {
      font-size: 11.5px; font-weight: 600; padding: 5px 10px; border-radius: 100px; border: 1px solid var(--line); background: var(--paper); color: var(--charcoal-soft); cursor: pointer;
      &.active { background: var(--charcoal); color: var(--cream); border-color: var(--charcoal); }
      &.handwritten { font-family: var(--font-handwritten); font-size: 14px; }
    }
  }

  .color-picker {
    display: flex; gap: 8px;
    .color-swatch {
      width: 24px; height: 24px; border-radius: 50%; cursor: pointer; border: 2px solid transparent; transition: 0.2s;
      &.black { background: var(--charcoal); }
      &.red { background: var(--ink-red); }
      &.active { box-shadow: 0 0 0 2px var(--sand), 0 0 0 4px #00A3FF; } /* Блакитне кільце вибору */
    }
  }

  .size-control {
    display: flex; align-items: center; gap: 10px; background: var(--paper); padding: 6px 10px; border-radius: 8px; border: 1px solid var(--line);
    .size-icon { font-weight: 700; color: var(--muted); &.small { font-size: 11px; } &.large { font-size: 16px; } }
    input[type=range] {
      flex: 1; -webkit-appearance: none; appearance: none; height: 3px; border-radius: 3px; background: var(--line); outline: none;
      &::-webkit-slider-thumb { -webkit-appearance: none; width: 16px; height: 16px; border-radius: 50%; background: #00A3FF; border: 2px solid var(--paper); cursor: pointer; }
      &::-moz-range-thumb { width: 14px; height: 14px; border-radius: 50%; background: #00A3FF; border: 2px solid var(--paper); cursor: pointer; }
    }
  }

  .upload-zone {
    border: 2px dashed #D2C9B8; border-radius: 14px; background: #F4EFEB; padding: 20px; text-align: center; margin-bottom: 12px;
    &.has-file { border-style: solid; border-color: var(--terracotta); background: var(--terracotta-wash); padding: 14px; }
    .upload-btn { display: inline-flex; align-items: center; gap: 8px; font-weight: 600; color: var(--charcoal); cursor: pointer; svg { color: var(--terracotta-dark); } }
  }

  .notice { margin-bottom: 10px; }

  .cta {
    width: 100%; border: none; border-radius: 16px; padding: 16px; font-family: var(--font-main); font-size: 15px; font-weight: 700; color: #fff; background: linear-gradient(180deg, #E06661 0%, var(--terracotta-dark) 100%); box-shadow: 0 10px 22px -8px rgba(217,83,79,0.55); display: flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer; margin-top: 10px;
    &:active { transform: translateY(1px); }
    &:disabled { opacity: .7; cursor: default; transform: none; }
  }
}
</style>
