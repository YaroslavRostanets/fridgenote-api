import type { AuthMode, User } from '~/types/api'
import { resetDemoData } from '~/utils/demoBackend'

const TOKEN_KEY = 'warmink.token'
const USER_KEY = 'warmink.user'
const MODE_KEY = 'warmink.mode'

interface AuthState {
  token: string | null
  user: User | null
  mode: AuthMode
}

function readStorage(): AuthState {
  try {
    const user = localStorage.getItem(USER_KEY)
    return {
      token: localStorage.getItem(TOKEN_KEY),
      user: user ? (JSON.parse(user) as User) : null,
      mode: localStorage.getItem(MODE_KEY) === 'demo' ? 'demo' : 'api'
    }
  } catch {
    return { token: null, user: null, mode: 'api' }
  }
}

/** Сесія: JWT + профіль у localStorage; режим 'api' або 'demo'. */
export function useAuth() {
  // ssr: false — localStorage доступний одразу
  const state = useState<AuthState>('auth', readStorage)

  // Чому сесію завершено (напр. 401 від API) — показує сторінка входу замість тихого повернення
  const notice = useState<string | null>('authNotice', () => null)

  const isAuthenticated = computed(() => Boolean(state.value.token && state.value.user))
  const isDemo = computed(() => state.value.mode === 'demo')

  function setSession(token: string, user: User, mode: AuthMode) {
    notice.value = null
    state.value = { token, user, mode }
    localStorage.setItem(TOKEN_KEY, token)
    localStorage.setItem(USER_KEY, JSON.stringify(user))
    localStorage.setItem(MODE_KEY, mode)
  }

  function setUser(user: User) {
    state.value = { ...state.value, user }
    localStorage.setItem(USER_KEY, JSON.stringify(user))
  }

  /** reason — пояснення для сторінки входу (сесію завершив сервер, а не людина). */
  function logout(reason?: string) {
    notice.value = reason ?? null
    const wasDemo = state.value.mode === 'demo'
    state.value = { token: null, user: null, mode: 'api' }
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    localStorage.removeItem(MODE_KEY)
    if (wasDemo) resetDemoData() // наступний демо-вхід — зі свіжими даними
    window.google?.accounts.id.disableAutoSelect()
  }

  return {
    user: computed(() => state.value.user),
    token: computed(() => state.value.token),
    mode: computed(() => state.value.mode),
    isAuthenticated,
    isDemo,
    notice,
    setSession,
    setUser,
    logout
  }
}
