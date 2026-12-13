interface Entry<T> {
  value: T;
  /** Після цього моменту значення застаріле: пробуємо оновити, але віддаємо його, якщо оновити не вийшло. */
  freshUntil: number;
  /** Після цього моменту значення не віддається взагалі. */
  staleUntil: number;
}

export interface TtlCacheOptions {
  /** Скільки значення вважається свіжим. */
  ttlMs: number;
  /** Скільки ще можна віддавати застаріле значення, якщо джерело недоступне. */
  staleMs: number;
  /** Після помилки не ходимо в джерело за цим ключем стільки часу. */
  errorBackoffMs: number;
  /** Найстаріші ключі витісняються, коли їх більше. */
  maxEntries: number;
}

/**
 * In-memory кеш з TTL: паралельні запити одного ключа ділять один виклик джерела,
 * при збої джерела віддається застаріле значення (якщо є), помилки не повторюються частіше за backoff.
 */
export class TtlCache<T> {
  private readonly entries = new Map<string, Entry<T>>();
  private readonly inFlight = new Map<string, Promise<T>>();
  private readonly failedUntil = new Map<string, number>();

  constructor(
    private readonly options: TtlCacheOptions,
    private readonly now: () => number = Date.now,
  ) {}

  /** Значення з кешу або з `load`; null, якщо джерело недоступне і застарілого значення немає. */
  async get(key: string, load: () => Promise<T>): Promise<T | null> {
    const now = this.now();
    const entry = this.entries.get(key);
    if (entry && now < entry.freshUntil) return entry.value;

    const stale = entry && now < entry.staleUntil ? entry.value : null;
    if ((this.failedUntil.get(key) ?? 0) > now) return stale;

    let pending = this.inFlight.get(key);
    if (!pending) {
      pending = load().finally(() => this.inFlight.delete(key));
      this.inFlight.set(key, pending);
    }

    try {
      const value = await pending;
      this.store(key, value);
      return value;
    } catch {
      this.failedUntil.set(key, this.now() + this.options.errorBackoffMs);
      return stale;
    }
  }

  get size(): number {
    return this.entries.size;
  }

  private store(key: string, value: T): void {
    const now = this.now();
    this.failedUntil.delete(key);
    this.entries.delete(key); // нове вставлення -> кінець порядку Map (найсвіжіший)
    this.entries.set(key, {
      value,
      freshUntil: now + this.options.ttlMs,
      staleUntil: now + this.options.ttlMs + this.options.staleMs,
    });
    while (this.entries.size > this.options.maxEntries) {
      const oldest = this.entries.keys().next().value as string;
      this.entries.delete(oldest);
    }
    if (this.failedUntil.size > this.options.maxEntries) this.failedUntil.clear();
  }
}
