import type { FetchError } from 'ofetch'
import type { AuthMode, AuthResponse, CityOption, Device, FridgeApi, NoteBitmaps, NoteHistoryItem, NoteMeta, User } from '~/types/api'
import { ApiError, nestErrorMessage } from '~/utils/apiError'
import { createDemoApi } from '~/utils/demoBackend'

let demoApi: FridgeApi | null = null

/** Клієнт fridgenote-api: Bearer-токен з localStorage, помилки -> ApiError, 401 -> вихід. */
function createHttpApi(): FridgeApi {
  // Захоплюємо в setup-контексті: catch нижче виконується вже поза ним
  const config = useRuntimeConfig()
  const auth = useAuth()
  const router = useRouter()

  const http = $fetch.create({
    baseURL: config.public.apiBase as string,
    onRequest({ options }) {
      const token = auth.token.value
      if (token) {
        const headers = new Headers(options.headers)
        headers.set('Authorization', `Bearer ${token}`)
        options.headers = headers
      }
    }
  })

  type RequestOptions = { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: object; query?: Record<string, unknown> }

  async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    try {
      return (await http(path, options)) as T
    } catch (error) {
      const fetchError = error as FetchError
      const status = fetchError.response?.status ?? 0
      if (status === 401 && path !== '/auth/google') {
        const reason = nestErrorMessage(fetchError.data, 'Unauthorized')
        auth.logout(`Сервер відхилив сесію: 401 на ${path} (${reason}). Увійди ще раз.`)
        await router.push({ path: '/login', query: { redirect: router.currentRoute.value.fullPath } })
      }
      throw new ApiError(nestErrorMessage(fetchError.data, status ? `HTTP ${status}` : 'Network error'), status)
    }
  }

  return {
    loginWithGoogle: idToken => request<AuthResponse>('/auth/google', { method: 'POST', body: { idToken } }),
    me: () => request<User>('/auth/me'),
    listDevices: () => request<Device[]>('/devices'),
    getDevice: id => request<Device>(`/devices/${id}`),
    pairDevice: (pairingCode, settings = {}) =>
      request<Device>('/devices/pair', { method: 'POST', body: { pairingCode, ...settings } }),
    updateDevice: (id, settings) => request<Device>(`/devices/${id}`, { method: 'PATCH', body: settings }),
    searchCities: query => request<CityOption[]>('/weather/cities', { query: { query } }),
    removeDevice: id => request<void>(`/devices/${id}`, { method: 'DELETE' }),
    sendNote: (deviceId, bitmaps: NoteBitmaps) =>
      request<NoteMeta>(`/devices/${deviceId}/notes`, { method: 'POST', body: bitmaps }),
    listNotes: (deviceId, limit = 10) =>
      request<NoteHistoryItem[]>(`/devices/${deviceId}/notes`, { query: { limit } })
  }
}

/**
 * Єдина точка доступу до даних. У демо-режимі ті самі методи працюють
 * на мокових даних у localStorage (utils/demoBackend.ts).
 */
export function useApi(mode?: AuthMode): FridgeApi {
  const auth = useAuth()
  if ((mode ?? auth.mode.value) === 'demo') {
    demoApi ??= createDemoApi()
    return demoApi
  }
  return createHttpApi()
}

/**
 * true — бекенд відповідає (будь-яким HTTP-статусом), false — недоступний.
 * Таймаут довгий: безкоштовний Render після сну прокидається до ~1 хв, і на телефоні
 * з повільним інтернетом 3 с не вистачало — сторінка входу помилково писала «сервер недоступний».
 */
export async function probeBackend(timeoutMs = 75_000): Promise<boolean> {
  const config = useRuntimeConfig()
  try {
    await $fetch.raw(`${config.public.apiBase}/health`, { ignoreResponseError: true, timeout: timeoutMs })
    return true
  } catch {
    return false
  }
}
