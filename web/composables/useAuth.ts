import type { User } from '~/types/api'

const TOKEN_KEY = 'warmink.token'
const USER_KEY = 'warmink.user'
/** Ключі прибраного демо-режиму: сесію з фейковим токеном і мокові дані просто стираємо. */
const LEGACY_DEMO_KEYS = ['warmink.mode', 'warmink.demo.v1']

interface AuthState {
  token: string | null
  user: User | null
}

function readStorage(): AuthState {
  try {
    if (localStorage.getItem('warmink.mode') === 'demo') {
      for (const key of [TOKEN_KEY, USER_KEY]) localStorage.removeItem(key)
    }
    for (const key of LEGACY_DEMO_KEYS) localStorage.removeItem(key)
    const user = localStorage.getItem(USER_KEY)
    return {
      token: localStorage.getItem(TOKEN_KEY),
      user: user ? (JSON.parse(user) as User) : null
    }
  } catch {
    return { token: null, user: null }
  }
}

/** Сесія: JWT + профіль у localStorage. */
export function useAuth() {
  // ssr: false — localStorage доступний одразу
  const state = useState<AuthState>('auth', readStorage)

  // Чому сесію завершено (напр. 401 від API) — показує сторінка входу замість тихого повернення
  const notice = useState<string | null>('authNotice', () => null)

  const isAuthenticated = computed(() => Boolean(state.value.token && state.value.user))

  function setSession(token: string, user: User) {
    notice.value = null
    state.value = { token, user }
    localStorage.setItem(TOKEN_KEY, token)
    localStorage.setItem(USER_KEY, JSON.stringify(user))
  }

  function setUser(user: User) {
    state.value = { ...state.value, user }
    localStorage.setItem(USER_KEY, JSON.stringify(user))
  }

  /** reason — пояснення для сторінки входу (сесію завершив сервер, а не людина). */
  function logout(reason?: string) {
    notice.value = reason ?? null
    state.value = { token: null, user: null }
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    window.google?.accounts.id.disableAutoSelect()
  }

  return {
    user: computed(() => state.value.user),
    token: computed(() => state.value.token),
    isAuthenticated,
    notice,
    setSession,
    setUser,
    logout
  }
}
