<script setup lang="ts">
import type { Device } from '~/types/api'
import { timeAgo } from '~/utils/format'

const props = defineProps<{ device: Device }>()
const emit = defineEmits<{ remove: []; settings: [] }>()

const copied = ref(false)

async function copyCode() {
  try {
    await navigator.clipboard.writeText(props.device.pairingCode)
    copied.value = true
    setTimeout(() => (copied.value = false), 1500)
  } catch {
    // буфер обміну недоступний (http без localhost) — код усе одно видно
  }
}
</script>

<template>
  <div class="header">
    <div class="status-row">
      <span class="status-pill" :class="{ offline: !device.isOnline }">
        <span class="dot" />{{ device.isOnline ? 'Online' : 'Offline' }}
      </span>
      <span class="synced">Останній синк: {{ timeAgo(device.lastSeenAt) }}</span>
    </div>

    <div class="share-row">
      <span class="share-label">Код для близьких:</span>
      <button class="code" :title="'Скопіювати код'" @click="copyCode">
        {{ device.pairingCode }}
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
        </svg>
      </button>
      <span v-if="copied" class="copied">Скопійовано</span>
    </div>
    <div class="weather-row">
      <span>Погода: <strong>{{ device.city }}</strong></span>
      <button class="link" @click="emit('settings')">Змінити</button>
    </div>
    <p v-if="!device.isOnline" class="offline-note">
      Магніт давно не виходив на зв'язок — нотатка з'явиться, щойно він синхронізується.
    </p>
    <button class="remove" @click="emit('remove')">Прибрати з мого акаунту</button>
  </div>
</template>

<style lang="scss" scoped>
.header {
  padding: 2px 20px 4px;

  .status-row {
    display: flex;
    align-items: center;
    gap: 8px;
    .synced { font-size: 12px; color: var(--muted); }
  }

  .share-row {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 10px;
    font-size: 12px;
    color: var(--charcoal-soft);
    flex-wrap: wrap;
  }

  .code {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    border: 1px dashed #D2C9B8;
    background: var(--sand);
    border-radius: 8px;
    padding: 3px 8px;
    font-family: var(--font-main);
    font-size: 12px;
    font-weight: 800;
    letter-spacing: .04em;
    color: var(--charcoal);
    cursor: pointer;
    svg { color: var(--muted); }
  }

  .copied { color: #3F8A57; font-weight: 700; }

  .weather-row {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
    font-size: 12px;
    color: var(--charcoal-soft);
    strong { color: var(--charcoal); }
  }

  .link {
    border: none;
    background: none;
    padding: 0;
    font-family: var(--font-main);
    font-size: 12px;
    font-weight: 700;
    color: var(--terracotta-dark);
    text-decoration: underline;
    cursor: pointer;
  }

  .offline-note { margin: 8px 0 0; font-size: 12px; color: var(--terracotta-dark); }

  // Непомітне посилання внизу шапки
  .remove {
    display: inline-block;
    margin-top: 8px;
    border: none;
    background: none;
    padding: 0;
    font-size: 11.5px;
    font-weight: 600;
    color: var(--muted);
    text-decoration: underline;
    cursor: pointer;
  }
}
</style>
