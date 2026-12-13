<script setup lang="ts">
import type { Device, DeviceLocation, DeviceSettings } from '~/types/api'
import { errorText } from '~/utils/apiError'

const props = defineProps<{ open: boolean; device: Device }>()
const emit = defineEmits<{ close: []; saved: [device: Device] }>()

const api = useApi()

const name = ref('')
const location = ref<DeviceLocation>({ city: '', latitude: 0, longitude: 0, timezone: '' })
const saving = ref(false)
const error = ref<string | null>(null)

function reset() {
  const { city, latitude, longitude, timezone } = props.device
  name.value = props.device.name
  location.value = { city, latitude, longitude, timezone }
  error.value = null
}

const locationChanged = computed(() =>
  location.value.city !== props.device.city
  || location.value.latitude !== props.device.latitude
  || location.value.longitude !== props.device.longitude
  || location.value.timezone !== props.device.timezone
)
const trimmedName = computed(() => name.value.trim())
const nameChanged = computed(() => trimmedName.value !== '' && trimmedName.value !== props.device.name)

async function save() {
  if (saving.value) return
  if (!nameChanged.value && !locationChanged.value) {
    emit('close')
    return
  }
  saving.value = true
  error.value = null
  try {
    const settings: DeviceSettings = {
      ...(nameChanged.value ? { name: trimmedName.value } : {}),
      ...(locationChanged.value ? location.value : {})
    }
    emit('saved', await api.updateDevice(props.device.id, settings))
    emit('close')
  } catch (e) {
    error.value = errorText(e)
  } finally {
    saving.value = false
  }
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.open) emit('close')
}

watch(() => props.open, open => open && reset(), { immediate: true })

onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <Transition name="drawer">
      <div v-if="open" class="backdrop" @click.self="emit('close')">
        <form class="drawer" role="dialog" aria-modal="true" aria-label="Налаштування магніта" @submit.prevent="save">
          <div class="grabber" />
          <header class="drawer-head">
            <div>
              <h2>Налаштування</h2>
              <p>Зміни побачать усі, хто додав цей магніт</p>
            </div>
            <button type="button" class="icon-btn" aria-label="Закрити" @click="emit('close')">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
            </button>
          </header>

          <label class="field">
            <span class="field-label">Назва</span>
            <input v-model="name" class="text-field" maxlength="64" placeholder="Кухня">
          </label>

          <div class="field">
            <span class="field-label">Місто для погоди</span>
            <CityPicker v-model="location" />
            <span class="hint">Магніт покаже нову погоду після наступного синку (до 15 хв).</span>
          </div>

          <div v-if="error" class="notice error">{{ error }}</div>

          <button type="submit" class="btn-primary" :disabled="saving">
            <span v-if="saving" class="spinner" />
            Зберегти
          </button>
        </form>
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
  display: flex;
  flex-direction: column;
  gap: 16px;
  background: var(--cream);
  border-top-left-radius: 28px;
  border-top-right-radius: 28px;
  padding: 12px 20px calc(24px + env(safe-area-inset-bottom));
  box-shadow: 0 -10px 40px rgba(40, 30, 15, 0.25);
}

.grabber { width: 38px; height: 4px; border-radius: 4px; background: var(--line); margin: 0 auto -4px; }

.drawer-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  h2 { margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.02em; }
  p { margin: 2px 0 0; font-size: 12.5px; color: var(--muted); }
}

.field { display: flex; flex-direction: column; }
.hint { font-size: 12px; color: var(--muted); margin-top: 6px; }

.drawer-enter-active, .drawer-leave-active { transition: background-color .25s; .drawer { transition: transform .25s ease; } }
.drawer-enter-from, .drawer-leave-to { background-color: transparent; .drawer { transform: translateY(100%); } }
</style>
