<script setup lang="ts">
import type { CityOption, DeviceLocation } from '~/types/api'
import { errorText } from '~/utils/apiError'

/**
 * Вибір міста погоди: «Визначити моє місто» (геолокація браузера + його часовий пояс)
 * або пошук через GET /api/weather/cities. Результат — назва + координати + часовий пояс.
 */
const model = defineModel<DeviceLocation>({ required: true })

const api = useApi()

const query = ref('')
const results = ref<CityOption[]>([])
const searching = ref(false)
const error = ref<string | null>(null)
const searched = ref(false)

let debounce: ReturnType<typeof setTimeout> | undefined
let requestSeq = 0

function cityDetails(city: CityOption): string {
  return [city.admin1, city.country].filter(Boolean).join(', ')
}

async function search(text: string) {
  const seq = ++requestSeq
  searching.value = true
  error.value = null
  try {
    const found = await api.searchCities(text)
    if (seq !== requestSeq) return // відповідь на застарілий запит
    results.value = found
    searched.value = true
  } catch (e) {
    if (seq === requestSeq) error.value = errorText(e)
  } finally {
    if (seq === requestSeq) searching.value = false
  }
}

watch(query, (text) => {
  clearTimeout(debounce)
  const trimmed = text.trim()
  if (trimmed.length < 2) {
    requestSeq++
    results.value = []
    searched.value = false
    searching.value = false
    return
  }
  debounce = setTimeout(() => search(trimmed), 350)
})

function choose(city: CityOption) {
  model.value = {
    city: city.name,
    latitude: city.latitude,
    longitude: city.longitude,
    timezone: city.timezone
  }
  query.value = ''
}

// ---- Геолокація ----
const MY_PLACE = 'Моє місце'
const locating = ref(false)
const geoSupported = ref(true)

function geoErrorText(e: GeolocationPositionError | Error): string {
  if (!window.isSecureContext) return 'Геолокація працює лише на https:// — вибери місто пошуком.'
  if ('code' in e) {
    if (e.code === e.PERMISSION_DENIED) {
      return 'Доступ до місцезнаходження заборонено. Дозволь його для цього сайту в налаштуваннях браузера або вибери місто пошуком.'
    }
    if (e.code === e.POSITION_UNAVAILABLE) return 'Телефон не зміг визначити місцезнаходження. Увімкни геолокацію або вибери місто пошуком.'
    if (e.code === e.TIMEOUT) return 'Місцезнаходження не визначилось вчасно. Спробуй ще раз або вибери місто пошуком.'
  }
  return `Не вдалося визначити місто: ${e.message}`
}

/** Часовий пояс браузера (IANA), якщо він схожий на справжній, інакше — поточний з моделі. */
function browserTimezone(): string {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  return tz && tz.includes('/') ? tz : model.value.timezone
}

function locate() {
  if (!navigator.geolocation) {
    error.value = 'Браузер не підтримує геолокацію — вибери місто пошуком.'
    return
  }
  locating.value = true
  error.value = null
  navigator.geolocation.getCurrentPosition(
    (position) => {
      locating.value = false
      query.value = ''
      // Для погоди досить ~100 м; назву міста за координатами Open-Meteo не дає — підпис «Моє місце»
      model.value = {
        city: MY_PLACE,
        latitude: Math.round(position.coords.latitude * 10_000) / 10_000,
        longitude: Math.round(position.coords.longitude * 10_000) / 10_000,
        timezone: browserTimezone()
      }
    },
    (e) => {
      locating.value = false
      error.value = geoErrorText(e)
    },
    { enableHighAccuracy: false, timeout: 15_000, maximumAge: 10 * 60_000 }
  )
}

onMounted(() => (geoSupported.value = 'geolocation' in navigator))
onUnmounted(() => clearTimeout(debounce))
</script>

<template>
  <div class="city-picker">
    <div class="current">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 21s-7-6.1-7-11.5a7 7 0 0114 0C19 14.9 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" />
      </svg>
      <span class="city">{{ model.city }}</span>
      <span class="coords">{{ model.latitude.toFixed(2) }}, {{ model.longitude.toFixed(2) }}</span>
    </div>

    <button v-if="geoSupported" type="button" class="btn-secondary locate" :disabled="locating" @click="locate">
      <span v-if="locating" class="spinner small" />
      <svg v-else width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
      </svg>
      {{ locating ? 'Визначаємо…' : 'Визначити моє місто' }}
    </button>

    <div class="search">
      <input
        v-model="query"
        class="text-field"
        type="search"
        maxlength="80"
        autocomplete="off"
        placeholder="Або знайди місто: почни вводити назву"
        aria-label="Пошук міста"
      >
      <span v-if="searching" class="spinner small" />
    </div>

    <div v-if="error" class="notice error">{{ error }}</div>

    <ul v-if="results.length" class="results">
      <li v-for="city in results" :key="`${city.latitude},${city.longitude}`">
        <button type="button" @click="choose(city)">
          <span class="name">{{ city.name }}</span>
          <span class="details">{{ cityDetails(city) }}</span>
        </button>
      </li>
    </ul>
    <p v-else-if="searched && !searching && !error" class="hint">Нічого не знайдено — спробуй іншу назву.</p>
  </div>
</template>

<style lang="scss" scoped>
.city-picker { display: flex; flex-direction: column; gap: 8px; }

.current {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 12px;
  background: var(--sand);
  border: 1px solid var(--line);
  border-radius: 12px;
  svg { color: var(--terracotta-dark); flex-shrink: 0; }
  .city { font-weight: 800; font-size: 15px; }
  .coords { margin-left: auto; font-size: 11.5px; color: var(--muted); font-variant-numeric: tabular-nums; }
}

.locate {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.search {
  position: relative;
  .text-field { width: 100%; }
  .spinner { position: absolute; right: 14px; top: 50%; margin-top: -6px; }
}

.spinner.small { width: 12px; height: 12px; }

.results {
  list-style: none;
  margin: 0;
  padding: 4px;
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 12px;
  max-height: 240px;
  overflow-y: auto;

  button {
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 1px;
    border: none;
    background: none;
    padding: 8px 10px;
    border-radius: 8px;
    text-align: left;
    font-family: var(--font-main);
    color: var(--charcoal);
    cursor: pointer;
    &:hover, &:focus-visible { background: var(--sand); }
  }
  .name { font-weight: 700; font-size: 14px; }
  .details { font-size: 12px; color: var(--muted); }
}

.hint { margin: 0; font-size: 12px; color: var(--muted); }
</style>
