<script setup lang="ts">
import type { Device } from '~/types/api'
import { errorText } from '~/utils/apiError'
import { initials } from '~/utils/format'

const api = useApi()
const auth = useAuth()

const devices = ref<Device[]>([])
const loading = ref(true)
const error = ref<string | null>(null)

async function load() {
  error.value = null
  try {
    devices.value = await api.listDevices()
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

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  load()
  timer = setInterval(load, 60_000) // статус online / телеметрія оновлюються самі
})
onUnmounted(() => clearInterval(timer))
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
          <div class="name">
            {{ auth.user.value?.name }}
            <span v-if="auth.isDemo.value" class="demo-badge">Демо</span>
          </div>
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

      <div v-if="loading" class="list">
        <div v-for="i in 2" :key="i" class="skeleton" style="height: 108px" />
      </div>

      <div v-else-if="error" class="notice error">
        {{ error }}
        <button class="retry" @click="load">Спробувати ще раз</button>
      </div>

      <div v-else-if="devices.length === 0" class="empty">
        <p class="hand">Тут поки порожньо</p>
        <p>Відскануй QR-код на екрані магніту (довге натискання кнопки) або введи код вручну.</p>
      </div>

      <div v-else class="list">
        <DeviceCard v-for="device in devices" :key="device.id" :device="device" />
      </div>

      <NuxtLink to="/pair" class="btn-primary add">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14" /></svg>
        Додати магніт
      </NuxtLink>
    </main>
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
  .name { font-size: 14px; font-weight: 700; display: flex; align-items: center; gap: 6px; }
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

.list { display: flex; flex-direction: column; gap: 12px; }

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
</style>
