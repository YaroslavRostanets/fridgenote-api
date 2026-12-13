// Реєстрація Service Worker (public/sw.js) — разом із manifest.webmanifest це дає
// Chrome на Android повноцінне «Встановити застосунок». У nuxt dev не реєструємо,
// щоб кеш не плутався з HMR; старий SW з dev-сесій прибираємо.
export default defineNuxtPlugin(() => {
  if (!('serviceWorker' in navigator)) return

  if (import.meta.dev) {
    navigator.serviceWorker.getRegistrations().then(regs => regs.forEach(reg => reg.unregister()))
    return
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((error: unknown) => {
      // Без SW застосунок працює як звичайний сайт — лише лог
      console.warn('Service Worker registration failed', error)
    })
  })
})
