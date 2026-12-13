import type { ServeStaticModuleOptions } from '@nestjs/serve-static';

/**
 * Статика Nuxt SPA на всіх маршрутах, крім /api і /api/*.
 * Невідомі шляхи (напр. /pair?code=WI-7KQ9-M2XD-4FJT) отримують index.html — SPA-фолбек;
 * невідомі /api/* лишаються Nest і отримують JSON 404.
 */
export function buildServeStaticOptions(rootPath: string): ServeStaticModuleOptions[] {
  return [{ rootPath, exclude: ['/api', '/api/{*path}'] }];
}
