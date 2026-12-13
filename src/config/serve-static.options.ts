import { basename } from 'node:path';
import type { ServerResponse } from 'node:http';
import type { ServeStaticModuleOptions } from '@nestjs/serve-static';

/** Файли, які браузер має перевіряти щоразу: інакше PWA і SPA довго тримають стару версію. */
const ALWAYS_REVALIDATE = new Set(['index.html', '200.html', '404.html', 'sw.js', 'manifest.webmanifest']);

/**
 * Cache-Control для статики: хешовані бандли Nuxt (/_nuxt/*) — назавжди, точки входу
 * (index.html, sw.js, маніфест) — no-cache, решта (іконки) — на добу.
 */
export function staticCacheHeaders(res: ServerResponse, filePath: string): void {
  const normalized = filePath.replaceAll('\\', '/');
  if (normalized.includes('/_nuxt/') && !normalized.includes('/_nuxt/builds/')) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  } else if (ALWAYS_REVALIDATE.has(basename(normalized))) {
    res.setHeader('Cache-Control', 'no-cache');
  } else {
    res.setHeader('Cache-Control', 'public, max-age=86400');
  }
  if (basename(normalized) === 'sw.js') res.setHeader('Service-Worker-Allowed', '/');
}

/**
 * Статика Nuxt SPA на всіх маршрутах, крім /api і /api/*.
 * Наявні файли (manifest.webmanifest, sw.js, іконки, /_nuxt/*) віддаються як є;
 * невідомі шляхи (напр. /pair?code=WI-7KQ9-M2XD-4FJT) отримують index.html — SPA-фолбек;
 * невідомі /api/* лишаються Nest і отримують JSON 404.
 */
export function buildServeStaticOptions(rootPath: string): ServeStaticModuleOptions[] {
  return [
    {
      rootPath,
      exclude: ['/api', '/api/{*path}'],
      serveStaticOptions: {
        setHeaders: staticCacheHeaders,
        // nuxt generate кладе login/index.html, pair/index.html...: без цього express.static
        // відповідав на /login редіректом 301 на /login/, і Nuxt-маршрут /login/ не проходив
        // перевірку middleware — токен у #hash після входу Google губився. Тепер такі шляхи
        // отримують index.html (SPA-фолбек) без редіректу.
        redirect: false,
      },
    },
  ];
}
