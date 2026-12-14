<script setup lang="ts">
import type { Device } from '~/types/api'
import { errorText } from '~/utils/apiError'
import { initials } from '~/utils/format'

const api = useApi()
const auth = useAuth()

const devices = ref<Device[]>([])
const loading = ref(true)
const error = ref<string | null>(null)
// Відв'язані в цій сесії: фонове оновлення, що стартувало до DELETE, не поверне картку
const unlinkedIds = new Set<string>()

async function load() {
  error.value = null
  try {
    const list = await api.listDevices()
    devices.value = list.filter(d => !unlinkedIds.has(d.id))
  } catch (e) {
    error.value = errorText(e)
  } finally {
    loading.value = false
  }
}

async function logout() {
  auth.logout()
  await navigateTo('/login', { replace: true })
}

// ---------------------------------------------------------------- відв'язка
const unlinkTarget = ref<Device | null>(null)
const unlinking = ref(false)
const unlinkError = ref<string | null>(null)
const toast = ref<string | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | undefined

function askUnlink(device: Device) {
  unlinkError.value = null
  unlinkTarget.value = device
}

function cancelUnlink() {
  unlinkTarget.value = null
}

async function confirmUnlink() {
  const device = unlinkTarget.value
  if (!device || unlinking.value) return
  unlinking.value = true
  unlinkError.value = null
  try {
    // DELETE /devices/:id прибирає лише рядок device_users поточного користувача
    await api.removeDevice(device.id)
    unlinkedIds.add(device.id)
    devices.value = devices.value.filter(d => d.id !== device.id)
    unlinkTarget.value = null
    toast.value = `«${device.name}» відв'язано від твого акаунту`
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => (toast.value = null), 3500)
  } catch (e) {
    unlinkError.value = errorText(e)
  } finally {
    unlinking.value = false
  }
}

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  load()
  timer = setInterval(load, 60_000) // статус online / телеметрія оновлюються самі
})
onUnmounted(() => {
  clearInterval(timer)
  clearTimeout(toastTimer)
})
</script>

<template>
  <div class="page">
    <header class="topbar">
      <div class="profile">
        <span class="avatar">
          <img v-if="auth.user.value?.avatarUrl" :src="auth.user.value.avatarUrl" alt="" referrerpolicy="no-referrer">
          <template v-else>{{ initials(auth.user.value?.name ?? '') }}</template>
        </span>
        <div class="who">
          <div class="name">{{ auth.user.value?.name }}</div>
          <div class="email">{{ auth.user.value?.email }}</div>
        </div>
      </div>
      <button class="icon-btn" title="Вийти" aria-label="Вийти" @click="logout">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
          <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" />
        </svg>
      </button>
    </header>

    <main class="page-pad content">
      <h1>Мої магніти</h1>

      <div v-if="loading" class="list" aria-busy="true" aria-label="Завантажуємо магніти">
        <DeviceCardSkeleton v-for="i in 2" :key="i" />
      </div>

      <div v-else-if="error && devices.length === 0" class="notice error">
        {{ error }}
        <button class="retry" @click="load">Спробувати ще раз</button>
      </div>

      <div v-else-if="devices.length === 0" class="empty">
        <p class="hand">Тут поки порожньо</p>
        <p>Відскануй QR-код на екрані магніту (довге натискання кнопки) або введи код вручну.</p>
      </div>

      <TransitionGroup v-else name="card" tag="div" class="list">
        <DeviceCard v-for="device in devices" :key="device.id" :device="device" @unlink="askUnlink(device)" />
      </TransitionGroup>

      <NuxtLink to="/pair" class="btn-primary add">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14" /></svg>
        Додати магніт
      </NuxtLink>
    </main>

    <ConfirmDialog
      :open="unlinkTarget !== null"
      title="Відв'язати магніт?"
      :message="unlinkTarget
        ? `«${unlinkTarget.name}» зникне з твого акаунту. В інших людей, які його додали, магніт залишиться, а записки на ньому не видаляться. Повернути його можна знову за кодом з QR.`
        : ''"
      confirm-label="Відв'язати"
      danger
      :busy="unlinking"
      :error="unlinkError"
      @confirm="confirmUnlink"
      @cancel="cancelUnlink"
    />

    <Transition name="fade">
      <div v-if="toast" class="toast notice success" role="status">{{ toast }}</div>
    </Transition>
  </div>
</template>

<style lang="scss" scoped>
.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18px 20px 6px;
}

.profile {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  .who { min-width: 0; }
  .name { font-size: 14px; font-weight: 700; }
  .email { font-size: 12px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
}

.content {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-top: 10px;
  padding-bottom: 28px;
  h1 { font-size: 26px; font-weight: 800; letter-spacing: -0.02em; margin: 8px 0 4px; }
}

.list { position: relative; display: flex; flex-direction: column; gap: 12px; }

.empty {
  text-align: center;
  padding: 28px 20px;
  border: 1px dashed #D2C9B8;
  border-radius: 20px;
  background: var(--sand);
  color: var(--charcoal-soft);
  font-size: 13.5px;
  p { margin: 0; }
  .hand { font-family: var(--font-handwritten); font-size: 30px; font-weight: 700; color: var(--charcoal); margin-bottom: 6px; }
}

.retry {
  display: block;
  margin-top: 8px;
  border: none;
  background: none;
  padding: 0;
  font-weight: 700;
  color: inherit;
  text-decoration: underline;
  cursor: pointer;
}

.add { margin-top: 4px; }

// Відв'язана картка зникає, решта плавно підтягується
.card-move, .card-leave-active { transition: transform .25s ease, opacity .2s ease; }
.card-leave-active { position: absolute; left: 0; right: 0; }
.card-leave-to { opacity: 0; transform: translateX(-24px); }
</style>
