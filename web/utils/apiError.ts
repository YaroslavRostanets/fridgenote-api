/** Помилка API з HTTP-статусом (0 — сервер недоступний). */
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message)
    this.name = 'ApiError'
  }

  get isNetwork(): boolean {
    return this.status === 0
  }
}

/** Повідомлення з тіла помилки NestJS: { message: string | string[] }. */
export function nestErrorMessage(data: unknown, fallback: string): string {
  if (data && typeof data === 'object' && 'message' in data) {
    const message = (data as { message: unknown }).message
    if (Array.isArray(message)) return message.join('; ')
    if (typeof message === 'string') return message
  }
  return fallback
}

export function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    return error.isNetwork ? 'Немає зв\'язку із сервером. Перевір інтернет і спробуй ще раз.' : error.message
  }
  return error instanceof Error ? error.message : 'Щось пішло не так'
}
