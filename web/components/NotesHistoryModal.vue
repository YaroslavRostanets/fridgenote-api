<script setup lang="ts">
import type { NoteHistoryItem } from '~/types/api'
import { errorText } from '~/utils/apiError'
import { bitmapsToCanvas } from '~/utils/einkExporter'
import { formatDateTime } from '~/utils/format'

const props = defineProps<{ open: boolean; deviceId: string; deviceName: string }>()
const emit = defineEmits<{ close: []; resent: [] }>()

const api = useApi()

const notes = ref<NoteHistoryItem[]>([])
const previews = ref<Record<string, string>>({})
const loading = ref(false)
const error = ref<string | null>(null)
const resendingId = ref<string | null>(null)
const resentId = ref<string | null>(null)

async function load() {
  loading.value = true
  error.value = null
  try {
    notes.value = await api.listNotes(props.deviceId, 10)
    // Прев'ю декодуємо з тих самих бітмапів, які отримує магніт
    const next: Record<string, string> = {}
    for (const note of notes.value) {
      next[note.id] = previews.value[note.id] ?? bitmapsToCanvas(note).toDataURL('image/png')
    }
    previews.value = next
  } catch (e) {
    error.value = errorText(e)
  } finally {
    loading.value = false
  }
}

async function resend(note: NoteHistoryItem) {
  resendingId.value = note.id
  error.value = null
  try {
    await api.sendNote(props.deviceId, { black_b64: note.black_b64, red_b64: note.red_b64 })
    resentId.value = note.id
    emit('resent')
    await load()
  } catch (e) {
    error.value = errorText(e)
  } finally {
    resendingId.value = null
  }
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.open) emit('close')
}

watch(() => props.open, (open) => {
  if (open) {
    resentId.value = null
    load()
  }
}, { immediate: true })

onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <Transition name="drawer">
      <div v-if="open" class="backdrop" @click.self="emit('close')">
        <section class="drawer" role="dialog" aria-modal="true" aria-label="Історія повідомлень">
          <div class="grabber" />
          <header class="drawer-head">
            <div>
              <h2>Історія</h2>
              <p>{{ deviceName }} · останні 10 записок</p>
            </div>
            <button class="icon-btn" aria-label="Закрити" @click="emit('close')">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
            </button>
          </header>

          <div v-if="error" class="notice error">{{ error }}</div>

          <div v-if="loading && notes.length === 0" class="list">
            <div v-for="i in 3" :key="i" class="skeleton" style="height: 86px; border-radius: 14px" />
          </div>

          <div v-else-if="notes.length === 0" class="empty">
            Ще жодної записки. Напиши першу — вона з'явиться тут.
          </div>

          <ul v-else class="list">
            <li v-for="note in notes" :key="note.id" class="item">
              <div class="thumb">
                <img :src="previews[note.id]" alt="Прев'ю записки">
              </div>
              <div class="meta">
                <div class="when">{{ formatDateTime(note.createdAt) }}</div>
                <span class="state" :class="{ viewed: note.isViewed }">
                  {{ note.isViewed ? 'Показано на магніті' : 'Очікує синку' }}
                </span>
                <button class="resend" :disabled="resendingId !== null" @click="resend(note)">
                  <span v-if="resendingId === note.id" class="spinner small" />
                  <template v-else>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M1 4v6h6M3.51 15a9 9 0 102.13-9.36L1 10" /></svg>
                  </template>
                  Повторити відправку
                </button>
              </div>
            </li>
          </ul>

          <p v-if="resentId" class="notice success sent">Надіслано ще раз — магніт покаже її на найближчому синку.</p>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style lang="scss" scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: rgba(30, 22, 12, 0.38);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  font-family: var(--font-main);
  color: var(--charcoal);
}

.drawer {
  width: 100%;
  max-width: 480px;
  max-height: 86vh;
  max-height: 86dvh;
  overflow-y: auto;
  background: var(--cream);
  border-top-left-radius: 28px;
  border-top-right-radius: 28px;
  padding: 12px 20px calc(24px + env(safe-area-inset-bottom));
  box-shadow: 0 -10px 40px rgba(40, 30, 15, 0.25);
}

.grabber { width: 38px; height: 4px; border-radius: 4px; background: var(--line); margin: 0 auto 12px; }

.drawer-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
  h2 { margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.02em; }
  p { margin: 2px 0 0; font-size: 12.5px; color: var(--muted); }
}

.list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }

.item {
  display: flex;
  gap: 12px;
  padding: 10px;
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 16px;
}

.thumb {
  width: 120px;
  flex-shrink: 0;
  aspect-ratio: 4 / 3;
  border-radius: 8px;
  padding: 5px;
  background: linear-gradient(155deg, var(--oak-1) 0%, var(--oak-2) 38%, var(--oak-3) 72%, var(--oak-4) 100%);
  img { display: block; width: 100%; height: 100%; border-radius: 2px; background: #FCFCFA; }
}

.meta {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  min-width: 0;
  .when { font-size: 13.5px; font-weight: 700; }
}

.state {
  font-size: 11px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 100px;
  background: var(--terracotta-wash);
  color: var(--terracotta-dark);
  &.viewed { background: #E7F3EA; color: #3F8A57; }
}

.resend {
  margin-top: auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1px solid var(--line);
  background: var(--sand);
  border-radius: 10px;
  padding: 6px 10px;
  font-size: 12px;
  font-weight: 700;
  color: var(--charcoal);
  cursor: pointer;
  &:disabled { opacity: .6; cursor: default; }
}

.spinner.small { width: 12px; height: 12px; }

.empty {
  padding: 24px 16px;
  text-align: center;
  font-size: 13px;
  color: var(--muted);
  background: var(--sand);
  border: 1px dashed var(--line);
  border-radius: 14px;
}

.sent { margin: 12px 0 0; }
.notice.error { margin-bottom: 10px; }

.drawer-enter-active, .drawer-leave-active { transition: background-color .25s; .drawer { transition: transform .25s ease; } }
.drawer-enter-from, .drawer-leave-to { background-color: transparent; .drawer { transform: translateY(100%); } }
</style>
