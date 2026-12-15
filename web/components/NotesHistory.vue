<script setup lang="ts">
import type { NoteHistoryItem, NoteStatus } from '~/types/api'
import { errorText } from '~/utils/apiError'
import { bitmapsToCanvas } from '~/utils/einkExporter'
import { formatDateTime, initials, timeAgo } from '~/utils/format'

/** Історія записок магніта по сторінках: «Показати ще» + лічильник сторінок (зручно на телефоні). */
const props = withDefaults(defineProps<{ deviceId: string; pageSize?: number }>(), { pageSize: 10 })
const emit = defineEmits<{ resent: []; total: [count: number] }>()

const api = useApi()
const auth = useAuth()

const items = ref<NoteHistoryItem[]>([])
const previews = ref<Record<string, string>>({})
const total = ref(0)
const deviceLastSeenAt = ref<string | null>(null)
const loading = ref(true) // перша сторінка (скелетон)
const loadingMore = ref(false)
const error = ref<string | null>(null)
const resendingId = ref<string | null>(null)

const hasMore = computed(() => items.value.length < total.value)
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / props.pageSize)))
const shownPages = computed(() => Math.max(1, Math.ceil(items.value.length / props.pageSize)))

function remember(notes: NoteHistoryItem[]) {
  // Прев'ю декодуємо з тих самих бітмапів, які отримує магніт
  for (const note of notes) {
    previews.value[note.id] ??= bitmapsToCanvas(note).toDataURL('image/png')
  }
}

function applyMeta(page: { total: number; deviceLastSeenAt: string | null }) {
  total.value = page.total
  deviceLastSeenAt.value = page.deviceLastSeenAt
  emit('total', page.total)
}

/** Перша сторінка заново (після відправки: нова записка — зверху). */
async function reload() {
  loading.value = true
  error.value = null
  try {
    const page = await api.listNotes(props.deviceId, 1, props.pageSize)
    remember(page.items)
    items.value = page.items
    applyMeta(page)
  } catch (e) {
    error.value = errorText(e)
  } finally {
    loading.value = false
  }
}

/**
 * Наступна сторінка. Номер рахуємо від уже показаних записок: якщо зверху з'явились нові,
 * сервер поверне кілька вже відомих — їх відкидаємо за id, нічого не пропускаючи.
 */
async function loadMore() {
  if (loadingMore.value || !hasMore.value) return
  loadingMore.value = true
  error.value = null
  try {
    const nextPage = Math.floor(items.value.length / props.pageSize) + 1
    const page = await api.listNotes(props.deviceId, nextPage, props.pageSize)
    const known = new Set(items.value.map(n => n.id))
    const fresh = page.items.filter(n => !known.has(n.id))
    remember(fresh)
    items.value = [...items.value, ...fresh]
    applyMeta(page)
  } catch (e) {
    error.value = errorText(e)
  } finally {
    loadingMore.value = false
  }
}

/** Тихе оновлення статусів (таймер сторінки): перша сторінка зливається з показаним списком. */
async function refresh() {
  if (loading.value || loadingMore.value) return
  try {
    const page = await api.listNotes(props.deviceId, 1, props.pageSize)
    const byId = new Map(page.items.map(n => [n.id, n]))
    const known = new Set(items.value.map(n => n.id))
    const fresh = page.items.filter(n => !known.has(n.id))
    remember(fresh)
    items.value = [...fresh, ...items.value.map(n => byId.get(n.id) ?? n)]
    applyMeta(page)
  } catch {
    // фонова перевірка: помилку покаже наступна явна дія
  }
}

async function resend(note: NoteHistoryItem) {
  resendingId.value = note.id
  error.value = null
  try {
    await api.sendNote(props.deviceId, { black_b64: note.black_b64, red_b64: note.red_b64 })
    emit('resent')
    await reload()
  } catch (e) {
    error.value = errorText(e)
  } finally {
    resendingId.value = null
  }
}

function authorLabel(note: NoteHistoryItem): string {
  if (!note.author) return 'Невідомий автор'
  return note.author.id === auth.user.value?.id ? 'Ти' : note.author.name
}

const STATUS_LABELS: Record<NoteStatus, string> = {
  pending: 'Очікує синку',
  delivered: 'На магніті (не прочитано)',
  read: 'Прочитано'
}

/** Підказка бейджа: коли доставлено / прочитано. */
function statusTitle(note: NoteHistoryItem): string | undefined {
  const lines: string[] = []
  if (note.deliveredAt) lines.push(`Доставлено: ${formatDateTime(note.deliveredAt)}`)
  if (note.readAt) lines.push(`Прочитано: ${formatDateTime(note.readAt)}`)
  return lines.join('\n') || undefined
}

defineExpose({ reload, refresh })

onMounted(reload)
watch(() => props.deviceId, () => {
  items.value = []
  previews.value = {}
  reload()
})
</script>

<template>
  <section class="history" aria-label="Історія повідомлень">
    <div class="head">
      <h2>Історія</h2>
      <span v-if="loading" class="skeleton line" style="width: 150px" />
      <span v-else class="sync">
        Магніт синхронізувався: <b>{{ timeAgo(deviceLastSeenAt) }}</b>
      </span>
    </div>

    <div v-if="error" class="notice error" role="alert">
      {{ error }}
      <button class="retry" @click="items.length ? loadMore() : reload()">Спробувати ще раз</button>
    </div>

    <!-- Скелетон: геометрія рядка історії (прев'ю 4:3 + 3 рядки) -->
    <ul v-if="loading" class="list" aria-busy="true" aria-label="Завантажуємо історію">
      <li v-for="i in 5" :key="i" class="item skeleton-card">
        <div class="thumb skeleton" />
        <div class="meta">
          <div class="skeleton line" style="width: 70%; height: 14px" />
          <div class="skeleton line" style="width: 45%" />
          <div class="skeleton pill" style="width: 110px" />
        </div>
      </li>
    </ul>

    <div v-else-if="items.length === 0 && !error" class="empty">
      Ще жодної записки. Напиши першу — вона з'явиться тут.
    </div>

    <template v-else>
      <TransitionGroup name="row" tag="ul" class="list">
        <li v-for="note in items" :key="note.id" class="item">
          <div class="thumb">
            <img :src="previews[note.id]" alt="Записка, як її покаже магніт">
          </div>
          <div class="meta">
            <div class="when">{{ formatDateTime(note.createdAt) }}</div>
            <div class="author" :title="note.author?.email">
              <span class="mini-avatar" aria-hidden="true">{{ note.author ? initials(note.author.name) : '?' }}</span>
              <span class="author-name">{{ authorLabel(note) }}</span>
            </div>
            <span class="state" :class="note.status" :title="statusTitle(note)">
              <span class="dot" />
              {{ STATUS_LABELS[note.status] }}
            </span>
            <button class="resend" :disabled="resendingId !== null" @click="resend(note)">
              <span v-if="resendingId === note.id" class="spinner small" />
              <svg v-else width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M1 4v6h6M3.51 15a9 9 0 102.13-9.36L1 10" /></svg>
              Надіслати ще раз
            </button>
          </div>
        </li>
      </TransitionGroup>

      <div class="pager">
        <span class="counter">
          Сторінка {{ shownPages }} з {{ totalPages }} · {{ items.length }} з {{ total }}
        </span>
        <button v-if="hasMore" class="btn-secondary more" :disabled="loadingMore" @click="loadMore">
          <span v-if="loadingMore" class="spinner small" />
          Показати ще
        </button>
      </div>

      <ul v-if="loadingMore" class="list" aria-hidden="true">
        <li v-for="i in 2" :key="i" class="item skeleton-card">
          <div class="thumb skeleton" />
          <div class="meta">
            <div class="skeleton line" style="width: 70%; height: 14px" />
            <div class="skeleton line" style="width: 45%" />
          </div>
        </li>
      </ul>
    </template>
  </section>
</template>

<style lang="scss" scoped>
.history {
  padding: 14px 20px calc(28px + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  h2 { margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.02em; }
  .sync { font-size: 12px; color: var(--muted); b { color: var(--charcoal-soft); } }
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
  img { display: block; width: 100%; height: 100%; border-radius: 2px; background: #FCFCFA; image-rendering: pixelated; }
  &.skeleton { padding: 0; background: linear-gradient(90deg, var(--sand) 0%, #FAF6EE 50%, var(--sand) 100%); background-size: 200% 100%; }
}

.meta {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  min-width: 0;
  .when { font-size: 13.5px; font-weight: 700; }
}

.author {
  display: flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  font-size: 12px;
  color: var(--charcoal-soft);
  .author-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
}

.mini-avatar {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 8.5px;
  font-weight: 800;
  background: var(--sand);
  border: 1px solid var(--line);
  color: var(--charcoal-soft);
}

.state {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 100px;
  background: var(--terracotta-wash);
  color: var(--terracotta-dark);
  .dot { width: 6px; height: 6px; flex-shrink: 0; border-radius: 50%; background: currentColor; }
  &.delivered { background: #FBF0D9; color: #8A5A12; }
  &.read { background: #E7F3EA; color: #3F8A57; }
}

.resend {
  margin-top: auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 34px;
  border: 1px solid var(--line);
  background: var(--sand);
  border-radius: 10px;
  padding: 6px 10px;
  font-family: var(--font-main);
  font-size: 12px;
  font-weight: 700;
  color: var(--charcoal);
  cursor: pointer;
  &:disabled { opacity: .6; cursor: default; }
}

.pager {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  margin-top: 2px;
  .counter { font-size: 12px; font-weight: 600; color: var(--muted); }
  .more { min-height: 48px; }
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

.retry {
  display: block;
  margin-top: 6px;
  border: none;
  background: none;
  padding: 0;
  font: inherit;
  font-weight: 700;
  color: inherit;
  text-decoration: underline;
  cursor: pointer;
}

.row-enter-active { transition: opacity .3s ease, transform .3s ease; }
.row-enter-from { opacity: 0; transform: translateY(-8px); }
</style>
