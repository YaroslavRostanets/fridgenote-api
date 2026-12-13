# fridgenote-api/web

WarmInk Note Studio — Nuxt 4 SPA (`ssr: false`) для E-Ink магніта FridgeNote.
Частина репозиторію `fridgenote-api`: збирається в `.output/public` і роздається NestJS. API-контракти — у [`../../CLAUDE.md`](../../CLAUDE.md).

## Запуск

```bash
npm install
# GOOGLE_CLIENT_ID береться з ../.env (fridgenote-api), окремий .env не обов'язковий
npm run dev               # http://localhost:3000; /api проксується на fridgenote-api (http://localhost:3001)
```

API викликається за відносним шляхом `/api` — у продакшні SPA і API на одному домені.

Без бекенду: на сторінці входу натисни **«Увійти в демо-режимі»** — 2 тестові магніти,
телеметрія та історія записок живуть у `localStorage` (`utils/demoBackend.ts`).

## Продакшн-збірка

```bash
npm run build             # = nuxt generate: статична SPA у .output/public — її роздає NestJS
                          # (з кореня fridgenote-api: npm run build:web)
```

Серверний варіант Nuxt (`nuxt build`) — `npm run build:server`; для роздачі через NestJS він не підходить (немає `index.html`).

## Перевірки

```bash
npx nuxi typecheck
npm run build
```

## Структура

```
pages/
  login.vue            Google Sign-In (POST /auth/google) + демо-вхід
  index.vue            мої магніти: статус, батарея, BME280
  pair.vue             прив'язка за кодом з QR (?code=WI-XXXX-XXXX-XXXX)
  devices/[id].vue     студія магніту: прев'ю, редактор, відправка, історія
components/            EinkPreview (Konva 400x300), NoteSheet, NotesHistoryModal, DeviceHeader, EnvWidget …
composables/
  useApi.ts            типізований клієнт (Bearer з localStorage) / демо-реалізація
  useAuth.ts           сесія та режим api | demo
  useDitheredImage.ts  живий дизеринг фото
utils/
  einkDither.ts        поріг / Floyd–Steinberg / Atkinson, палітра Ч/Б або Ч/Б+червоний
  einkExporter.ts      растр -> 2 канали по 15000 байт (1 bpp, MSB first) -> Base64 і назад
  demoBackend.ts       мок-API у localStorage
middleware/auth.global.ts  редірект на /login і назад (зберігає ?code= з QR)
```

## PWA

- `public/manifest.webmanifest` (`display: standalone`, іконки 192/512 + maskable), `public/sw.js`
  (оболонка офлайн; `/api/*` і не-GET не кешуються), реєстрація — `plugins/pwa.client.ts` (лише у збірці, не в `nuxt dev`).
- Іконки: `node scripts/generate-icons.mjs` -> `public/icons/*`.
- Після зміни логіки `sw.js` збільш `VERSION` у ньому, щоб старий кеш очистився.

## Вхід через Google на телефоні

На сенсорних екранах і в установленому PWA кнопка Google працює в redirect-режимі: Google надсилає форму на
`/api/auth/google/redirect`, бекенд повертає на `/login#token=...`. Потрібно, щоб `<origin>/api/auth/google/redirect`
був в *Authorized redirect URIs* OAuth Client ID. Помилки входу показуються прямо на екрані входу.
