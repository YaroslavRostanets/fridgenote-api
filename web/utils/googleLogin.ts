// Допоміжне для входу через Google: вибір popup/redirect, nonce і розбір відповіді
// бекенду після redirect-входу (/login#token=...&nonce=... або /login#error=...).
//
// Усе зберігається в localStorage, а не в sessionStorage: на телефоні перехід через
// accounts.google.com інколи відкриває повернення в новій вкладці / Custom Tab, де
// sessionStorage порожній, і nonce "губився".

const NONCE_KEY = 'warmink.loginNonce'
const REDIRECT_KEY = 'warmink.loginRedirect'
const NONCE_TTL_MS = 30 * 60 * 1000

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

function readStoredNonce(): { value: string; createdAt: number } | null {
  try {
    const stored = JSON.parse(localStorage.getItem(NONCE_KEY) ?? 'null')
    return stored && typeof stored.value === 'string' && typeof stored.createdAt === 'number' ? stored : null
  } catch {
    return null
  }
}

/** Nonce поточної спроби входу: той самий 30 хв, щоб кілька відкритих сторінок входу не перебивали одна одну. */
export function loginNonce(): string {
  const stored = readStoredNonce()
  if (stored && Date.now() - stored.createdAt < NONCE_TTL_MS) return stored.value
  const value = randomNonce()
  localStorage.setItem(NONCE_KEY, JSON.stringify({ value, createdAt: Date.now() }))
  return value
}

const REDIRECT_TTL_MS = 30 * 60 * 1000

export function isSafeRedirect(target: unknown): target is string {
  return typeof target === 'string' && target.startsWith('/') && !target.startsWith('//') && !target.startsWith('/login')
}

/**
 * Куди повернути людину після входу (напр. /pair?code=WI-... з QR магніта).
 * localStorage, бо redirect-вхід Google повертає на /login без query, а на телефоні
 * інколи в іншій вкладці. Діє 30 хв — старий шлях не «вистрілить» за кілька днів.
 */
export function rememberLoginRedirect(target: string): void {
  if (!isSafeRedirect(target) || target === '/') return
  localStorage.setItem(REDIRECT_KEY, JSON.stringify({ target, savedAt: Date.now() }))
}

export function peekLoginRedirect(): string | null {
  try {
    const stored = JSON.parse(localStorage.getItem(REDIRECT_KEY) ?? 'null')
    if (stored && isSafeRedirect(stored.target) && Date.now() - stored.savedAt < REDIRECT_TTL_MS) return stored.target
  } catch {
    // старий формат або зіпсоване значення — ігноруємо
  }
  return null
}

export function clearLoginRedirect(): void {
  localStorage.removeItem(REDIRECT_KEY)
}

/** Сирі дані з #hash після повернення від бекенду. */
export interface GoogleReturn {
  token: string | null
  nonce: string | null
  error: string | null
}

/** Розбирає #token=...&nonce=... / #error=... ; null — у хеші немає даних входу. */
export function parseGoogleReturn(hash: string): GoogleReturn | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  const token = params.get('token')
  const error = params.get('error')
  if (token === null && error === null) return null
  return { token, nonce: params.get('nonce'), error }
}

/**
 * Перевіряє повернення: токен приймається лише з nonce, який згенерував цей браузер,
 * — так підкинутий чужий вхід не підмінить сесію. Будь-яка невдача — з конкретною причиною.
 */
export function verifyGoogleReturn(ret: GoogleReturn): { token: string } | { error: string } {
  if (ret.error) return { error: `Вхід не вдався на сервері: ${ret.error}` }
  if (!ret.token || ret.token.split('.').length !== 3) {
    return { error: 'Сервер повернув некоректний токен входу (очікувався JWT). Спробуй ще раз.' }
  }
  const stored = readStoredNonce()
  localStorage.removeItem(NONCE_KEY)
  if (!ret.nonce) {
    return { error: 'Не збігся nonce: Google не повернув nonce у токені. Онови сторінку входу й спробуй ще раз.' }
  }
  if (!stored) {
    return {
      error: 'Не збігся nonce: у цьому браузері немає збереженого nonce (вхід почато в іншому браузері або дані сайту очищено). Спробуй ще раз.'
    }
  }
  if (stored.value !== ret.nonce) {
    return { error: 'Не збігся nonce: відповідь Google належить іншій спробі входу. Натисни «Продовжити з Google» ще раз.' }
  }
  return { token: ret.token }
}
