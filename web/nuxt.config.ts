import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'

/** Змінна з .env бекенду (fridgenote-api/.env) — один .env на весь репозиторій. */
function apiEnv(key: string): string | undefined {
  try {
    return parseEnv(readFileSync(fileURLToPath(new URL('../.env', import.meta.url)), 'utf8'))[key]
  } catch {
    return undefined // файлу немає (Render: змінні в оточенні)
  }
}

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  ssr: false,
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  css: [
    fileURLToPath(new URL('./assets/scss/main.scss', import.meta.url))
  ],
  // SPA (nuxt generate): значення вшиваються в збірку з env на момент build.
  runtimeConfig: {
    public: {
      // Відносний шлях: фронтенд роздає сам fridgenote-api, тож працює на будь-якому домені
      // (localhost:3001, *.onrender.com). Перевизначається NUXT_PUBLIC_API_BASE.
      apiBase: '/api',
      // Той самий OAuth Client ID, що й у бекенду: NUXT_PUBLIC_GOOGLE_CLIENT_ID, GOOGLE_CLIENT_ID з оточення
      // (Render) або з ../.env (локально)
      googleClientId: process.env.NUXT_PUBLIC_GOOGLE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || apiEnv('GOOGLE_CLIENT_ID') || ''
    }
  },
  // nuxt dev (:3000): /api/* проксується на локальний fridgenote-api (:3001), CORS не потрібен
  nitro: {
    devProxy: {
      '/api': { target: 'http://localhost:3001/api', changeOrigin: true }
    }
  },
  app: {
    head: {
      title: 'WarmInk — Note Studio',
      htmlAttrs: { lang: 'uk' },
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=0' },
        { name: 'theme-color', content: '#FDFBF7' }
      ],
      link: [
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Caveat:wght@500;600;700&display=swap' }
      ]
    }
  }
})
