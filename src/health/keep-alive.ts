import { Logger } from '@nestjs/common';

export const KEEP_ALIVE_INTERVAL_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15_000;

/**
 * Render (free-план) присипляє сервіс після ~15 хв без вхідних запитів, а магніт синхронізується
 * раз на 15 хв — тож сервер сам себе пінгує через публічну адресу кожні 10 хв.
 * Без baseUrl (локально) нічого не робить. Помилки лише логуються: процес вони не кладуть.
 */
export function startKeepAlive(
  baseUrl: string | undefined,
  intervalMs = KEEP_ALIVE_INTERVAL_MS,
  logger: Pick<Logger, 'log' | 'warn'> = new Logger('KeepAlive'),
): NodeJS.Timeout | null {
  if (!baseUrl) return null;
  const url = `${baseUrl.replace(/\/+$/, '')}/api/health`;

  const ping = async () => {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      if (!response.ok) logger.warn(`GET ${url} -> HTTP ${response.status}`);
    } catch (error) {
      logger.warn(`GET ${url} failed: ${(error as Error).message}`);
    }
  };

  const timer = setInterval(() => void ping(), intervalMs);
  timer.unref(); // таймер не тримає процес живим при завершенні
  logger.log(`Pinging ${url} every ${Math.round(intervalMs / 60_000)} min`);
  return timer;
}
