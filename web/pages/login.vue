<script setup lang="ts">
import { errorText } from '~/utils/apiError'

const GSI_SRC = 'https://accounts.google.com/gsi/client'

const config = useRuntimeConfig()
const route = useRoute()
const auth = useAuth()

const googleClientId = config.public.googleClientId as string
const googleButton = ref<HTMLDivElement | null>(null)
const backendUp = ref<boolean | null>(null) // null — ще перевіряємо
const busy = ref(false)
const error = ref<string | null>(null)

const redirectTarget = computed(() => {
  const r = route.query.redirect
  return typeof r === 'string' && r.startsWith('/') && !r.startsWith('//') ? r : '/'
})

async function finishLogin() {
  await navigateTo(redirectTarget.value, { replace: true })
}

async function onGoogleCredential(response: GoogleCredentialResponse) {
  busy.value = true
  error.value = null
  try {
    const { accessToken, user } = await useApi('api').loginWithGoogle(response.credential)
    auth.setSession(accessToken, user, 'api')
    await finishLogin()
  } catch (e) {
    error.value = errorText(e)
  } finally {
    busy.value = false
  }
}

async function enterDemo() {
  busy.value = true
  error.value = null
  try {
    const { accessToken, user } = await useApi('demo').loginWithGoogle('demo')
    auth.setSession(accessToken, user, 'demo')
    await finishLogin()
  } catch (e) {
    error.value = errorText(e)
  } finally {
    busy.value = false
  }
}

function loadGsi(): Promise<void> {
  if (window.google?.accounts) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = GSI_SRC
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Google Sign-In script failed to load'))
    document.head.appendChild(script)
  })
}

onMounted(async () => {
  backendUp.value = await probeBackend()
  if (!backendUp.value || !googleClientId) return
  try {
    await loadGsi()
    window.google!.accounts.id.initialize({
      client_id: googleClientId,
      callback: onGoogleCredential,
      cancel_on_tap_outside: true
    })
    if (googleButton.value) {
      window.google!.accounts.id.renderButton(googleButton.value, {
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        width: Math.min(340, googleButton.value.clientWidth || 340),
        locale: 'uk'
      })
    }
  } catch (e) {
    error.value = errorText(e)
  }
})
</script>

<template>
  <div class="page login">
    <div class="hero">
      <div class="mini-frame" aria-hidden="true">
        <div class="mini-screen">
          <span class="hand">Привіт!</span>
          <span class="hand red">&lt;3</span>
        </div>
      </div>
      <h1>WarmInk</h1>
      <p>Теплі записки на E-Ink магніт на холодильнику.</p>
    </div>

    <div class="actions">
      <div v-if="backendUp === null" class="notice checking">
        <span class="spinner" /> Перевіряємо з'єднання з сервером…
      </div>

      <template v-else-if="backendUp">
        <div v-if="googleClientId" class="google-slot">
          <div ref="googleButton" class="google-btn" />
          <div v-if="busy" class="google-busy"><span class="spinner" /></div>
        </div>
        <div v-else class="notice">
          Вхід через Google не налаштований: задай <code>NUXT_PUBLIC_GOOGLE_CLIENT_ID</code>
          (той самий Client ID, що й у <code>fridgenote-api/.env</code>).
        </div>
      </template>

      <div v-else class="notice">
        Сервер <code>{{ config.public.apiBase }}</code> недоступний.
        Можна спробувати все в демо-режимі — дані зберігаються лише в цьому браузері.
      </div>

      <div v-if="error" class="notice error">{{ error }}</div>

      <div class="divider"><span>або</span></div>

      <button
        :class="backendUp === false ? 'btn-primary' : 'btn-secondary'"
        :disabled="busy"
        @click="enterDemo"
      >
        Увійти в демо-режимі
      </button>
      <p class="fine">Демо: 2 тестові магніти, телеметрія й історія записок без бекенду.</p>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.login {
  justify-content: space-between;
  padding: 48px 24px 32px;
  background:
    radial-gradient(120% 60% at 50% 0%, #FFFFFF 0%, transparent 70%),
    var(--cream);
}

.hero {
  text-align: center;
  margin-top: 24px;

  h1 { font-size: 34px; font-weight: 800; letter-spacing: -0.03em; margin: 28px 0 6px; }
  p { margin: 0; color: var(--charcoal-soft); font-size: 15px; }
}

.mini-frame {
  width: 220px;
  margin: 0 auto;
  aspect-ratio: 4 / 3;
  border-radius: 12px;
  padding: 12px;
  background: linear-gradient(155deg, var(--oak-1) 0%, var(--oak-2) 38%, var(--oak-3) 72%, var(--oak-4) 100%);
  box-shadow: var(--shadow), inset 0 2px 3px rgba(255, 240, 215, 0.5), inset 0 -3px 6px rgba(60, 35, 10, 0.35);
  transform: rotate(-3deg);
}

.mini-screen {
  width: 100%;
  height: 100%;
  background: #FCFCFA;
  border-radius: 3px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  box-shadow: inset 0 0 0 1px rgba(60, 35, 10, 0.35);

  .hand { font-family: var(--font-handwritten); font-size: 34px; font-weight: 700; line-height: 1; }
  .red { color: var(--ink-red); font-size: 28px; }
}

.actions {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 40px;
}

.checking { display: flex; align-items: center; gap: 10px; color: var(--muted); }

.google-slot {
  position: relative;
  display: flex;
  justify-content: center;
  min-height: 44px;
  .google-btn { width: 100%; display: flex; justify-content: center; }
  .google-busy {
    position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
    background: rgba(253, 251, 247, 0.8); color: var(--terracotta-dark); border-radius: 100px;
  }
}

.divider {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
  &::before, &::after { content: ''; flex: 1; height: 1px; background: var(--line); }
}

.fine { margin: 0; text-align: center; font-size: 12px; color: var(--muted); }

code { font-size: 12px; background: rgba(0, 0, 0, 0.04); padding: 1px 4px; border-radius: 4px; }
</style>
