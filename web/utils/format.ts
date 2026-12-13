/** "щойно", "5 хв тому", "2 год тому", "3 дн тому" */
export function timeAgo(iso: string | null, now: number = Date.now()): string {
  if (!iso) return 'ще не синхронізувався'
  const sec = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (sec < 60) return 'щойно'
  const min = Math.round(sec / 60)
  if (min < 60) return `${min} хв тому`
  const hours = Math.round(min / 60)
  if (hours < 24) return `${hours} год тому`
  return `${Math.round(hours / 24)} дн тому`
}

/** "29 лист., 21:40" */
export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('uk-UA', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(iso))
}

export function formatTemp(value: number | null): string {
  return value === null ? '—' : `${value.toFixed(1)}°C`
}

export function formatPercent(value: number | null): string {
  return value === null ? '—' : `${Math.round(value)}%`
}

export function formatPressure(value: number | null): string {
  return value === null ? '—' : `${Math.round(value)} hPa`
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]!.toUpperCase())
    .join('') || '?'
}
