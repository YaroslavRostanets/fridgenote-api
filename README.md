# WarmInk / FridgeNote — API + веб

Один репозиторій і один Render Web Service: NestJS 12 + PostgreSQL (TypeORM) віддає `/api/*`,
а зібрану Nuxt SPA з [`web/`](web/README.md) — на всіх інших шляхах (з фолбеком на `index.html`).
Архітектура та API-контракти — у [`../CLAUDE.md`](../CLAUDE.md). Swagger: `/api/docs`.

```
src/            NestJS (усі маршрути під префіксом /api)
web/            Nuxt 4 SPA -> web/.output/public (запити на відносний /api)
render.yaml     Blueprint для Render
```

## Локально (PostgreSQL без Docker)

```bash
cp .env.example .env     # DB_PASSWORD, JWT_SECRET, GOOGLE_CLIENT_ID — один .env і для API, і для збірки web/
npm install
npm run db:create        # CREATE DATABASE, якщо її ще немає
npm run migration:run
npm run build            # web/ (nuxt generate) + nest build
npm run start:prod       # http://localhost:3001 — SPA, /api/*, /api/docs
```

Розробка: `npm run start:dev` (API, :3001) і `npm run dev:web` (Nuxt, http://localhost:3000; `/api` проксується на :3001).

## Деплой на Render.com

1. **База.** PostgreSQL 13+: Render Postgres (*Internal Database URL*), Neon або Supabase — скопіюй connection string.
   У production до `DATABASE_URL` підключаємось по SSL з `rejectUnauthorized: false`; якщо база без SSL — `DB_SSL=false`.
2. **Сервіс.** Запуш цей репозиторій (корінь — `fridgenote-api`) на GitHub, у Render: **New → Blueprint** —
   Render прочитає [`render.yaml`](render.yaml):
   - build: `npm install --include=dev && npm run build` (devDependencies потрібні для збірки, а `NODE_ENV=production`
     діє і під час неї);
   - start: `npm run start:render` — `typeorm migration:run`, потім `node dist/main`;
   - health check: `/api/health`; Node 22 (`engines` у `package.json`);
   - попросить `DATABASE_URL` і `GOOGLE_CLIENT_ID`; `JWT_SECRET` згенерує сам.
3. **Google Sign-In.** У цьому Client ID додай `https://<сервіс>.onrender.com` в *Authorized JavaScript origins*
   і `https://<сервіс>.onrender.com/api/auth/google/redirect` в *Authorized redirect URIs* — на телефонах і у
   встановленому PWA вхід іде через redirect (popup там блокується). Локально — те саме для `http://localhost:3000`.
   Client ID вшивається у фронтенд під час збірки — після його зміни зроби новий деплой.
4. **Магніт.** У `main/Config.h`: `API_BASE_URL "https://<сервіс>.onrender.com/api"`,
   `WEB_BASE_URL "https://<сервіс>.onrender.com"`, перепроший.

Free-план засинає після ~15 хв без запитів, тому сервер сам пінгує `${RENDER_EXTERNAL_URL}/api/health`
кожні 10 хв (`RENDER_EXTERNAL_URL` Render задає автоматично; локально пінгу немає).

### Змінні оточення (повний список — [`.env.example`](.env.example))

| Змінна | Render | Локально |
| --- | --- | --- |
| `NODE_ENV` | `production` (render.yaml) | `development` |
| `PORT` | задає Render | `3001` |
| `DATABASE_URL` | вводиш при створенні Blueprint | або `DB_HOST` / `DB_PORT` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` |
| `DB_SSL` | порожньо (авто: SSL) | порожньо (авто: без SSL) |
| `JWT_SECRET` | генерує Render | ≥ 32 символи |
| `JWT_EXPIRES_IN` | `7d` | `7d` |
| `GOOGLE_CLIENT_ID` | вводиш при створенні Blueprint | з Google Cloud Console |
| `CORS_ORIGINS` | не потрібна | `http://localhost:3000` |
| `WEB_DIST_PATH` | `web/.output/public` (дефолт) | те саме |
| `RENDER_EXTERNAL_URL` | задає Render | не задавати |

## Скрипти

| Команда | Що робить |
| --- | --- |
| `npm run build` | `build:web` (залежності + `nuxt generate` у `web/`) і `nest build` |
| `npm run build:web` / `npm run build:api` | лише фронтенд / лише бекенд |
| `npm run start:render` | міграції + `node dist/main` (Render) |
| `npm run start:prod` | `node dist/main` |
| `npm run start:dev` / `npm run dev:web` | dev-сервери API / Nuxt |
| `npm run db:create` | `CREATE DATABASE` для `DB_NAME`, якщо її немає |
| `npm run migration:run` / `migration:revert` / `migration:show` | міграції (із `nest build` перед ними) |
| `npm run migration:generate -- src/database/migrations/Name` | згенерувати міграцію з різниці сутностей і БД |
| `npm test` / `npm run test:e2e` | unit / HTTP-тести (без БД) |

## Структура `src/`

```
main.ts                    префікс /api, ValidationPipe, CORS, Swagger, keep-alive
app.module.ts              Config (.env), TypeORM (DATABASE_URL / DB_*), ServeStatic (web/.output/public), модулі
config/                    валідація .env, опції статики (виключення /api і /api/*)
database/                  DataSource для CLI, міграції, SSL
users/                     User
auth/                      POST /auth/google, GET /auth/me, JwtAuthGuard
devices/                   Device, register / pair / reset-pairing, DeviceTokenGuard
health/                    GET /health, keep-alive для Render
notes/                     Note, sync з чергою непрочитаних, POST /device/messages/read, нотатки користувача
weather/                   Open-Meteo: погода для /devices/sync і пошук міст, кеш у пам'яті 30 хв
```
