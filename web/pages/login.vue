<script setup lang="ts">
import type { User } from '~/types/api'
import { ApiError, errorText, nestErrorMessage } from '~/utils/apiError'
import {
  clearLoginRedirect,
  type GoogleReturn,
  inAppBrowserName,
  isSafeRedirect,
  loginNonce,
  peekLoginRedirect,
  prefersRedirectLogin,
  rememberLoginRedirect,
  verifyGoogleReturn
} from '~/utils/googleLogin'

const GSI_SRC = 'https://accounts.google.com/gsi/client'

const config = useRuntimeConfig()
const route = useRoute()
const auth = useAuth()

const googleClientId = config.public.googleClientId as string
const googleButton = ref<HTMLDivElement | null>(null)
const backendUp = ref<boolean | null>(null) // null — ще перевіряємо
const waking = ref(false) // перевірка триває довше кількох секунд: Render прокидається
const busy = ref(false)
const error = ref<string | null>(null)
const inApp = ref<string | null>(null)
const origin = ref('')
const redirectMode = ref(false)
const finishing = ref(false) // обробляємо повернення з Google
// Дані з /login#token=... забрав плагін 00.google-return ще до роутера
const googleReturn = useState<GoogleReturn | null>('googleReturn', () => null)

// Куди після входу: ?redirect=..., інакше збережене middleware (напр. /pair?code=WI-... з QR)
const redirectTarget = computed(() => {
  const r = route.query.redirect
  return isSafeRedirect(r) ? r : peekLoginRedirect() ?? '/'
})

async function finishLogin() {
  const target = redirectTarget.value
  clearLoginRedirect()
  await navigateTo(target, { replace: true })
}

/** Помилка входу з причиною — щоб на телефоні було видно, що сталося, без DevTools. */
function loginError(e: unknown): string {
  if (e instanceof ApiError && e.status === 401) {
    return `Сервер не прийняв вхід Google (${e.message}). Перевір, що GOOGLE_CLIENT_ID на сервері й у збірці фронтенду однаковий.`
  }
  if (e instanceof ApiError && !e.isNetwork) return `Помилка сервера (HTTP ${e.status}): ${e.message}`
  return errorText(e)
}

async function onGoogleCredential(response: GoogleCredentialResponse) {
  busy.value = true
  error.value = null
  try {
    const { accessToken, user } = await useApi('api').loginWithGoogle(response.credential)
    auth.setSession(accessToken, user, 'api')
    await finishLogin()
  } catch (e) {
    error.value = loginError(e)
  } finally {
    busy.value = false
  }
}

/** Повернення з redirect-входу: бекенд віддав /login#token=... — перевіряємо токен через /auth/me. */
async function completeRedirectLogin(token: string) {
  busy.value = true
  finishing.value = true
  try {
    const user = await $fetch<User>(`${config.public.apiBase}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 75_000
    }).catch((e: { response?: { status: number }; data?: unknown }) => {
      const status = e.response?.status ?? 0
      throw new ApiError(nestErrorMessage(e.data, status ? `HTTP ${status}` : 'Network error'), status)
    })
    auth.setSession(token, user, 'api')
    await finishLogin()
  } catch (e) {
    const status = e instanceof ApiError ? e.status : 0
    error.value = status
      ? `Помилка перевірки токена: ${status} (${(e as ApiError).message}). Токен від /api/auth/google/redirect не прийняв /api/auth/me — перевір, що JWT_SECRET не змінювався між запитами (кілька інстансів?).`
      : `Помилка перевірки токена: ${errorText(e)}`
  } finally {
    busy.value = false
    finishing.value = false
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
    script.onerror = () =>
      reject(new Error('Не вдалося завантажити Google Sign-In (accounts.google.com). Перевір інтернет або вимкни блокувальник реклами.'))
    document.head.appendChild(script)
  })
}

async function setupGoogleButton() {
  await loadGsi()
  redirectMode.value = prefersRedirectLogin()
  window.google!.accounts.id.initialize({
    client_id: googleClientId,
    callback: onGoogleCredential,
    nonce: loginNonce(),
    cancel_on_tap_outside: true,
    itp_support: true,
    // Телефон / PWA: Google відкривається на всю вкладку і надсилає результат на бекенд,
    // той повертає сюди /login#token=... (див. src/auth/google-redirect.ts)
    ...(redirectMode.value
      ? { ux_mode: 'redirect' as const, login_uri: `${window.location.origin}${config.public.apiBase}/auth/google/redirect` }
      : { ux_mode: 'popup' as const })
  })
  rememberLoginRedirect(redirectTarget.value) // на випадок, якщо query загубиться дорогою через Google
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
}

onMounted(async () => {
  origin.value = window.location.origin
  inApp.value = inAppBrowserName()

  // Причина, з якої сервер завершив попередню сесію (401)
  if (auth.notice.value) {
    error.value = auth.notice.value
    auth.notice.value = null
  }

  const pending = googleReturn.value
  googleReturn.value = null
  const redirected = pending ? verifyGoogleReturn(pending) : null
  if (redirected && 'error' in redirected) error.value = redirected.error
  if (redirected && 'token' in redirected) finishing.value = true

  const wakingTimer = setTimeout(() => (waking.value = true), 3000)
  backendUp.value = await probeBackend()
  clearTimeout(wakingTimer)
  waking.value = false

  if (redirected && 'token' in redirected) {
    await completeRedirectLogin(redirected.token)
    if (auth.isAuthenticated.value) return
    // не вийшло — помилка вже на екрані, показуємо кнопку Google для повторної спроби
  }
  if (!backendUp.value || !googleClientId) return
  await nextTick() // кнопка Google рендериться в div, що з'являється після backendUp
  try {
    await setupGoogleButton()
  } catch (e) {
    error.value = errorText(e)
  }
})

async function retryProbe() {
  backendUp.value = null
  error.value = null
  backendUp.value = await probeBackend()
  if (backendUp.value && googleClientId) {
    await nextTick()
    await setupGoogleButton().catch((e: unknown) => (error.value = errorText(e)))
  }
}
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
      <div v-if="inApp" class="notice warn">
        Ти у вбудованому браузері {{ inApp }} — Google не дозволяє входити звідси.
        Відкрий цю сторінку в Chrome або Safari (меню <b>⋮</b> / «Поділитися» → «Відкрити в браузері»).
      </div>

      <div v-if="finishing" class="notice checking">
        <span class="spinner" /> Завершуємо вхід через Google…
      </div>

      <div v-else-if="backendUp === null" class="notice checking">
        <span class="spinner" />
        <span v-if="waking">Сервер прокидається після сну — це може зайняти до хвилини…</span>
        <span v-else>Перевіряємо з'єднання з сервером…</span>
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
        Сервер <code>{{ origin }}{{ config.public.apiBase }}</code> не відповідає.
        Перевір інтернет і <button type="button" class="link" @click="retryProbe">спробуй ще раз</button>,
        або спробуй усе в демо-режимі — дані зберігаються лише в цьому браузері.
      </div>

      <div v-if="error" class="notice error" role="alert">
        <p class="error-text">{{ error }}</p>
        <details>
          <summary>Що перевірити</summary>
          <ul>
            <li>У Google Cloud Console → Credentials → цей OAuth Client ID:
              <i>Authorized JavaScript origins</i> містить <code>{{ origin }}</code>,
              а <i>Authorized redirect URIs</i> — <code>{{ origin }}{{ config.public.apiBase }}/auth/google/redirect</code>.</li>
            <li>Сторінка відкрита в Chrome / Safari, а не у вбудованому браузері месенджера.</li>
            <li>Режим входу: {{ redirectMode ? 'перехід на сторінку Google (redirect)' : 'вікно Google (popup)' }}.</li>
          </ul>
        </details>
      </div>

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

.warn { background: var(--terracotta-wash); color: var(--terracotta-dark); }

.error {
  .error-text { margin: 0; white-space: pre-line; word-break: break-word; }
  details { margin-top: 8px; font-size: 12px; color: var(--charcoal-soft); }
  summary { cursor: pointer; font-weight: 600; }
  ul { margin: 6px 0 0; padding-left: 18px; display: flex; flex-direction: column; gap: 4px; }
  code { word-break: break-all; }
}

.link {
  padding: 0; border: 0; background: none; font: inherit; color: var(--terracotta-dark);
  text-decoration: underline; cursor: pointer;
}

code { font-size: 12px; background: rgba(0, 0, 0, 0.04); padding: 1px 4px; border-radius: 4px; }
</style>
