// Допоміжне для входу через Google: вибір popup/redirect, nonce і розбір відповіді
// бекенду після redirect-входу (/login#token=...&nonce=... або /login#error=...).

const NONCE_KEY = 'warmink.loginNonce'
const REDIRECT_KEY = 'warmink.loginRedirect'

/**
 * Redirect замість popup: на телефонах popup Google часто блокується або відкривається
 * в окремій вкладці й не повертає результат; у встановленому PWA popup не працює зовсім.
 */
export function prefersRedirectLogin(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    window.matchMedia('(display-mode: standalone)').matches ||
    // iOS: окрема ознака встановленого на домашній екран застосунку
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

/** Вбудовані браузери соцмереж і WebView: Google блокує в них вхід (disallowed_useragent). */
export function inAppBrowserName(): string | null {
  const ua = navigator.userAgent
  if (/FBAN|FBAV|FB_IAB/.test(ua)) return 'Facebook'
  if (/Instagram/.test(ua)) return 'Instagram'
  if (/Telegram/i.test(ua)) return 'Telegram'
  if (/Line\//.test(ua)) return 'LINE'
  if (/Viber/i.test(ua)) return 'Viber'
  if (/; wv\)/.test(ua)) return 'WebView'
  return null
}

/** Випадковий nonce; crypto.getRandomValues працює і на http:// (LAN), на відміну від randomUUID. */
function randomNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

/** Nonce поточної спроби входу (той самий, доки вхід не завершився). */
export function loginNonce(): string {
  let nonce = sessionStorage.getItem(NONCE_KEY)
  if (!nonce) {
    nonce = randomNonce()
    sessionStorage.setItem(NONCE_KEY, nonce)
  }
  return nonce
}

/** Куди повернутись після redirect-входу (Google повертає на /login без query). */
export function rememberLoginRedirect(target: string): void {
  sessionStorage.setItem(REDIRECT_KEY, target)
}

export function takeLoginRedirect(): string | null {
  const target = sessionStorage.getItem(REDIRECT_KEY)
  sessionStorage.removeItem(REDIRECT_KEY)
  return target && target.startsWith('/') && !target.startsWith('//') ? target : null
}

export type RedirectLoginResult = { token: string } | { error: string } | null

/**
 * Читає й одразу прибирає з адреси #token/#error від бекенду.
 * Токен приймається лише з тим nonce, який згенерувала ця вкладка: так чужий
 * (підкинутий) вхід не підмінить сесію.
 */
export function consumeRedirectLogin(): RedirectLoginResult {
  const hash = window.location.hash.slice(1)
  if (!hash) return null
  const params = new URLSearchParams(hash)
  const token = params.get('token')
  const error = params.get('error')
  if (!token && !error) return null

  history.replaceState(history.state, '', window.location.pathname + window.location.search)

  if (error) return { error }
  const expected = sessionStorage.getItem(NONCE_KEY)
  sessionStorage.removeItem(NONCE_KEY)
  if (!expected || params.get('nonce') !== expected) {
    return { error: 'Вхід не підтверджено: сесія входу застаріла або відкрита в іншій вкладці. Натисни «Продовжити з Google» ще раз.' }
  }
  return { token: token! }
}
