// Усі сторінки, крім /login, — лише після входу. Після входу повертаємо туди,
// куди людина йшла (важливо для /pair?code=... з QR на магніті).
export default defineNuxtRouteMiddleware((to) => {
  const { isAuthenticated } = useAuth()

  if (to.path === '/login') {
    if (isAuthenticated.value) {
      const redirect = typeof to.query.redirect === 'string' ? to.query.redirect : '/'
      return navigateTo(redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/')
    }
    return
  }

  if (!isAuthenticated.value) {
    return navigateTo({ path: '/login', query: to.fullPath !== '/' ? { redirect: to.fullPath } : {} })
  }
})
