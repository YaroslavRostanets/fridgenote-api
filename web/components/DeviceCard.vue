<script setup lang="ts">
import type { Device } from '~/types/api'
import { formatPercent, formatPressure, formatTemp, timeAgo } from '~/utils/format'

defineProps<{ device: Device }>()
</script>

<template>
  <NuxtLink :to="`/devices/${device.id}`" class="device-card">
    <div class="mini-oak" aria-hidden="true"><div class="mini-eink" /></div>

    <div class="body">
      <div class="title-row">
        <h2>{{ device.name }}</h2>
        <BatteryIndicator :level="device.batteryLevel" />
      </div>

      <div class="status-row">
        <span class="status-pill" :class="{ offline: !device.isOnline }">
          <span class="dot" />{{ device.isOnline ? 'Online' : 'Offline' }}
        </span>
        <span class="synced">синк {{ timeAgo(device.lastSeenAt) }}</span>
      </div>

      <div class="climate">
        <span><b>{{ formatTemp(device.temperature) }}</b></span>
        <span class="sep" />
        <span><b>{{ formatPercent(device.humidity) }}</b></span>
        <span class="sep" />
        <span><b>{{ formatPressure(device.pressure) }}</b></span>
      </div>
    </div>

    <svg class="chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M9 18l6-6-6-6" />
    </svg>
  </NuxtLink>
</template>

<style lang="scss" scoped>
.device-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px;
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 20px;
  color: inherit;
  text-decoration: none;
  box-shadow: 0 8px 20px -16px rgba(60, 45, 25, 0.45);
  transition: transform .12s;
  &:active { transform: scale(0.99); }
}

.mini-oak {
  width: 64px;
  aspect-ratio: 4 / 3;
  border-radius: 8px;
  padding: 5px;
  flex-shrink: 0;
  background: linear-gradient(155deg, var(--oak-1) 0%, var(--oak-2) 38%, var(--oak-3) 72%, var(--oak-4) 100%);
  box-shadow: inset 0 1px 2px rgba(255, 240, 215, 0.5), inset 0 -2px 3px rgba(60, 35, 10, 0.35);
  .mini-eink {
    width: 100%; height: 100%; border-radius: 2px; background: #FCFCFA;
    background-image: linear-gradient(var(--line) 1px, transparent 1px);
    background-size: 100% 6px;
    background-position: 0 8px;
  }
}

.body { flex: 1; min-width: 0; }

.title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  h2 { margin: 0; font-size: 17px; font-weight: 800; letter-spacing: -0.01em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
}

.status-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  .synced { font-size: 12px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
}

.climate {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  font-size: 12.5px;
  color: var(--charcoal-soft);
  b { font-weight: 700; color: var(--charcoal); }
  .sep { width: 3px; height: 3px; border-radius: 50%; background: var(--muted); opacity: .6; }
}

.chevron { color: var(--muted); flex-shrink: 0; }
</style>
