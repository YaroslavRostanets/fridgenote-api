<script setup lang="ts">
const props = defineProps<{ level: number | null }>()

const fillWidth = computed(() => (props.level === null ? 0 : Math.max(1, Math.round((props.level / 100) * 12))))
const low = computed(() => props.level !== null && props.level < 20)
</script>

<template>
  <span class="battery-chip" :class="{ low }" :title="level === null ? 'Заряд невідомий' : `Заряд ${level}%`">
    <svg width="18" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
      <rect x="2" y="7" width="18" height="10" rx="2" />
      <path d="M22 10v4" stroke-linecap="round" />
      <rect x="4" y="9" :width="fillWidth" height="6" rx="1" fill="currentColor" stroke="none" opacity=".85" />
    </svg>
    {{ level === null ? '—' : `${level}%` }}
  </span>
</template>
