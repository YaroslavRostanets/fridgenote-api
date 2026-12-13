<script setup lang="ts">
import { DEFAULT_LOCATION, type DeviceLocation } from '~/types/api'
import { errorText } from '~/utils/apiError'
import { isValidPairingCode, normalizePairingCode } from '~/utils/pairingCode'

const route = useRoute()
const api = useApi()
const auth = useAuth()

/** Частина коду після "WI-", у вигляді XXXX-XXXX-XXXX */
const codeBody = ref('')
const name = ref('')
/** Міняємо місто лише якщо користувач його вибрав: інакше в уже налаштованого магніта воно лишається */
const location = ref<DeviceLocation>({ ...DEFAULT_LOCATION })
const locationChosen = ref(false)
watch(location, () => (locationChosen.value = true))
const busy = ref(false)
const error = ref<string | null>(null)
const fromQr = ref(false)

function formatBody(raw: string): string {
  let cleaned = raw.toUpperCase().replace(/[^0-9A-Z]/g, '')
  if (cleaned.startsWith('WI') && cleaned.length > 12) cleaned = cleaned.slice(2) // вставили повний код
  cleaned = cleaned.replace(/O/g, '0').replace(/[IL]/g, '1').slice(0, 12)
  return (cleaned.match(/.{1,4}/g) ?? []).join('-')
}

const fullCode = computed(() => normalizePairingCode(`WI-${codeBody.value}`))
const codeComplete = computed(() => codeBody.value.replace(/-/g, '').length === 12)
const codeValid = computed(() => isValidPairingCode(fullCode.value))

function onCodeInput(event: Event) {
  const input = event.target as HTMLInputElement
  codeBody.value = formatBody(input.value)
  input.value = codeBody.value
}

async function submit() {
  if (!codeValid.value || busy.value) return
  busy.value = true
  error.value = null
  try {
    const device = await api.pairDevice(fullCode.value, {
      name: name.value.trim() || undefined,
      ...(locationChosen.value ? location.value : {})
    })
    await navigateTo(`/devices/${device.id}`, { replace: true })
  } catch (e) {
    error.value = errorText(e)
  } finally {
    busy.value = false
  }
}

onMounted(() => {
  const code = route.query.code
  if (typeof code === 'string' && code) {
    codeBody.value = formatBody(normalizePairingCode(code))
    fromQr.value = codeValid.value
  }
})
</script>

<template>
  <div class="page">
    <header class="topbar">
      <NuxtLink to="/" class="icon-btn" aria-label="Назад">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
      </NuxtLink>
      <span class="title">Додати магніт</span>
      <span class="spacer" />
    </header>

    <form class="page-pad content" @submit.prevent="submit">
      <div class="illustration" aria-hidden="true">
        <div class="qr-frame">
          <div class="qr">
            <span v-for="i in 25" :key="i" :class="{ on: [1, 2, 3, 5, 6, 8, 11, 13, 15, 16, 19, 21, 22, 23, 25].includes(i) }" />
          </div>
        </div>
      </div>

      <p class="lead">
        Затисни кнопку на магніті на 3–5 секунд — на екрані з'явиться QR-код.
        Відскануй його камерою телефону або введи код вручну.
      </p>

      <div v-if="fromQr" class="notice success">Код підхоплено з QR. Залишилось натиснути «Прив'язати».</div>
      <div v-if="auth.isDemo.value" class="notice">Демо-режим: підійде будь-який код правильного формату.</div>

      <label class="field">
        <span class="field-label">Код прив'язки</span>
        <div class="code-input" :class="{ invalid: codeComplete && !codeValid }">
          <span class="prefix">WI-</span>
          <input
            :value="codeBody"
            inputmode="text"
            autocapitalize="characters"
            autocomplete="off"
            spellcheck="false"
            placeholder="7KQ9-M2XD-4FJT"
            maxlength="16"
            @input="onCodeInput"
          >
        </div>
        <span v-if="codeComplete && !codeValid" class="hint error-text">У коді є недопустимий символ (наприклад, U).</span>
        <span v-else class="hint">Великі чи малі літери — неважливо.</span>
      </label>

      <label class="field">
        <span class="field-label">Назва (необов'язково)</span>
        <input v-model="name" class="text-field" maxlength="64" placeholder="Кухня">
        <span class="hint">Назву бачитимуть усі, хто додав цей магніт.</span>
      </label>

      <div class="field">
        <span class="field-label">Місто для погоди</span>
        <CityPicker v-model="location" />
        <span class="hint">За замовчуванням — Київ. Змінити можна будь-коли в налаштуваннях магніта.</span>
      </div>

      <div v-if="error" class="notice error">{{ error }}</div>

      <button type="submit" class="btn-primary" :disabled="!codeValid || busy">
        <span v-if="busy" class="spinner" />
        Прив'язати
      </button>
    </form>
  </div>
</template>

<style lang="scss" scoped>
.topbar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 18px 20px 6px;
  .title { flex: 1; text-align: center; font-weight: 800; font-size: 16px; }
  .spacer { width: 38px; }
}

.content {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-top: 12px;
  padding-bottom: 28px;
}

.illustration { display: flex; justify-content: center; padding: 8px 0 0; }

.qr-frame {
  width: 150px;
  aspect-ratio: 4 / 3;
  border-radius: 12px;
  padding: 10px;
  background: linear-gradient(155deg, var(--oak-1) 0%, var(--oak-2) 38%, var(--oak-3) 72%, var(--oak-4) 100%);
  box-shadow: var(--shadow), inset 0 2px 3px rgba(255, 240, 215, 0.5), inset 0 -3px 6px rgba(60, 35, 10, 0.35);
  display: flex;
  .qr {
    flex: 1;
    background: #FCFCFA;
    border-radius: 3px;
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 3px;
    padding: 12px 28px;
    span { border-radius: 1px; &.on { background: var(--charcoal); } }
  }
}

.lead { margin: 0; text-align: center; color: var(--charcoal-soft); font-size: 14px; line-height: 1.45; }

.field { display: flex; flex-direction: column; }

.code-input {
  display: flex;
  align-items: center;
  border: 1px solid var(--line);
  background: var(--paper);
  border-radius: 14px;
  padding: 0 14px;
  &:focus-within { border-color: var(--terracotta); box-shadow: 0 0 0 3px var(--terracotta-wash); }
  &.invalid { border-color: var(--terracotta-dark); }
  .prefix { font-weight: 800; color: var(--muted); font-size: 18px; letter-spacing: .06em; font-variant-numeric: tabular-nums; }
  input {
    flex: 1;
    min-width: 0;
    border: none;
    outline: none;
    background: transparent;
    padding: 14px 0 14px 2px;
    font-family: var(--font-main);
    font-size: 18px;
    font-weight: 800;
    letter-spacing: .06em;
    color: var(--charcoal);
    text-transform: uppercase;
    font-variant-numeric: tabular-nums;
    &::placeholder { color: #CFC6B6; font-weight: 700; }
  }
}

.hint { font-size: 12px; color: var(--muted); margin-top: 6px; }
.error-text { color: var(--terracotta-dark); }
</style>
