import { parseGoogleReturn, type GoogleReturn } from '~/utils/googleLogin'

/**
 * Повернення з redirect-входу Google: бекенд відправляє на /login#token=...&nonce=...
 * Забираємо хеш ДО першої навігації роутера (плагіни виконуються раніше за initial navigation
 * і route middleware), бо будь-який редірект у middleware стер би його. Хеш одразу прибираємо
 * з адресного рядка, щоб токен не лишався в історії; обробляє його сторінка /login.
 */
export default defineNuxtPlugin({
  name: 'google-return',
  enforce: 'pre',
  setup() {
    const pending = useState<GoogleReturn | null>('googleReturn', () => null)
    const ret = parseGoogleReturn(window.location.hash)
    if (!ret) return
    pending.value = ret
    history.replaceState(history.state, '', window.location.pathname + window.location.search)
  }
})
