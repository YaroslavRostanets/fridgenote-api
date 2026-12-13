import { clearLoginRedirect, isSafeRedirect, peekLoginRedirect, rememberLoginRedirect, type GoogleReturn } from '~/utils/googleLogin'

/** '/login/' і '/login' — та сама сторінка (статика може віддати будь-який варіант). */
function normalizePath(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, '') : path
}

// Усі сторінки, крім /login, — лише після входу. Після входу повертаємо туди,
// куди людина йшла (важливо для /pair?code=... з QR на магніті).
export default defineNuxtRouteMiddleware((to) => {
  const { isAuthenticated } = useAuth()
  const googleReturn = useState<GoogleReturn | null>('googleReturn', () => null)
  const path = normalizePath(to.path)

  // Повернення з Google (дані вже забрав плагін 00.google-return): його завершує лише /login
  if (googleReturn.value) {
    return path === '/login' ? undefined : navigateTo('/login', { replace: true })
  }

  if (path === '/login') {
    if (isAuthenticated.value) {
      const target = isSafeRedirect(to.query.redirect) ? to.query.redirect : peekLoginRedirect() ?? '/'
      clearLoginRedirect()
      return navigateTo(target, { replace: true })
    }
    return
  }

  if (!isAuthenticated.value) {
    const target = to.fullPath !== '/' ? normalizePath(to.path) + to.fullPath.slice(to.path.length) : '/'
    // Напр. /pair?code=WI-... з QR: запам'ятовуємо й у localStorage — query губиться при вході через Google redirect
    rememberLoginRedirect(target)
    return navigateTo({ path: '/login', query: target !== '/' ? { redirect: target } : {} })
  }
})
