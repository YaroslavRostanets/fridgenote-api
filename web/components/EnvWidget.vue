<script setup lang="ts">
import type { Device } from '~/types/api'
import { formatPercent, formatTemp } from '~/utils/format'

defineProps<{ device: Device }>()
</script>

<template>
  <div class="env-bar" title="BME280 у магніті">
    <div class="env-item">
      <div class="env-icon">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <path d="M14 14.76V3.5a2.5 2.5 0 00-5 0v11.26a4.5 4.5 0 105 0z" />
        </svg>
      </div>
      <div>
        <div class="env-val">{{ formatTemp(device.temperature) }}</div>
        <div class="env-label">Температура</div>
      </div>
    </div>
    <div class="env-divider" />
    <div class="env-item">
      <div class="env-icon humid">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 2.5s6.5 7.02 6.5 11.5a6.5 6.5 0 11-13 0C5.5 9.52 12 2.5 12 2.5z" />
        </svg>
      </div>
      <div>
        <div class="env-val">{{ formatPercent(device.humidity) }}</div>
        <div class="env-label">Вологість</div>
      </div>
    </div>
    <div class="env-divider" />
    <div class="env-item">
      <div class="env-icon press">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="13" r="8" /><path d="M12 13l3.5-3.5M12 5V3" />
        </svg>
      </div>
      <div>
        <div class="env-val">{{ device.pressure === null ? '—' : Math.round(device.pressure) }}</div>
        <div class="env-label">hPa</div>
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.env-bar {
  margin: 10px 20px 0;
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: 12px 10px;
  display: flex;
  align-items: stretch;

  .env-item {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 2px 6px;
    min-width: 0;
  }

  .env-icon {
    width: 32px;
    height: 32px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--sand);
    color: var(--terracotta-dark);
    flex-shrink: 0;

    &.humid { color: #4472A8; background: #E8EEF6; }
    &.press { color: var(--oak-4); background: #F3EADF; }
  }

  .env-val {
    font-size: 15px;
    font-weight: 700;
    line-height: 1.1;
    white-space: nowrap;
  }

  .env-label {
    font-size: 11px;
    color: var(--muted);
    font-weight: 500;
    margin-top: 1px;
  }

  .env-divider {
    width: 1px;
    background: var(--line);
    margin: 2px 2px;
  }
}
</style>
