// Клієнт Open-Meteo (без ключа): прогноз і пошук міст. Лише HTTP і розбір відповіді, без кешу.

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const REQUEST_TIMEOUT_MS = 8000;

/** Скільки днів прогнозу віддається магніту (завтра і далі, без сьогодні). */
export const FORECAST_DAYS = 3;

export interface DailyForecast {
  /** YYYY-MM-DD у часовому поясі пристрою */
  date: string;
  /** WMO weather code */
  weatherCode: number;
  /** °C */
  tempMin: number;
  /** °C */
  tempMax: number;
  /** %, null — немає даних */
  precipProb: number | null;
  /** м/с */
  windSpeed: number;
}

export interface Weather {
  /** °C */
  temperature: number;
  /** WMO weather code */
  weatherCode: number;
  isDay: boolean;
  /** Поточне зміщення часового поясу пристрою від UTC (з урахуванням літнього часу) */
  utcOffsetSeconds: number;
  /** Завтра, післязавтра, ще день */
  daily: DailyForecast[];
  /** Коли бекенд отримав ці дані від Open-Meteo */
  fetchedAt: string;
}

export interface CityResult {
  name: string;
  /** Область / регіон */
  admin1: string | null;
  country: string | null;
  countryCode: string | null;
  latitude: number;
  longitude: number;
  timezone: string;
}

export class OpenMeteoError extends Error {}

async function getJson(url: URL): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch (error) {
    throw new OpenMeteoError(`Open-Meteo unreachable: ${(error as Error).message}`);
  }
  if (!response.ok) throw new OpenMeteoError(`Open-Meteo HTTP ${response.status}`);
  return response.json();
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const round1 = (value: number) => Math.round(value * 10) / 10;

export async function fetchForecast(latitude: number, longitude: number, timezone: string): Promise<Weather> {
  const url = new URL(FORECAST_URL);
  url.search = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: 'temperature_2m,weather_code,is_day',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max',
    forecast_days: String(FORECAST_DAYS + 1), // індекс 0 — сьогодні
    wind_speed_unit: 'ms',
    timezone,
  }).toString();
  return parseForecast(await getJson(url));
}

/** Відповідь /v1/forecast -> Weather; кидає OpenMeteoError, якщо чогось потрібного немає. */
export function parseForecast(body: unknown, fetchedAt: Date = new Date()): Weather {
  const data = body as {
    utc_offset_seconds?: unknown;
    current?: { temperature_2m?: unknown; weather_code?: unknown; is_day?: unknown };
    daily?: Record<string, unknown[] | undefined>;
  };
  const current = data?.current;
  if (!current || !isNumber(current.temperature_2m) || !isNumber(current.weather_code)) {
    throw new OpenMeteoError('Open-Meteo response has no current weather');
  }

  const daily = data.daily ?? {};
  const days: DailyForecast[] = [];
  for (let i = 1; i <= FORECAST_DAYS; i++) {
    const date = daily.time?.[i];
    const code = daily.weather_code?.[i];
    const max = daily.temperature_2m_max?.[i];
    const min = daily.temperature_2m_min?.[i];
    if (typeof date !== 'string' || !isNumber(code) || !isNumber(max) || !isNumber(min)) {
      throw new OpenMeteoError(`Open-Meteo response has no daily forecast for day ${i}`);
    }
    const precip = daily.precipitation_probability_max?.[i];
    const wind = daily.wind_speed_10m_max?.[i];
    days.push({
      date,
      weatherCode: code,
      tempMin: round1(min),
      tempMax: round1(max),
      precipProb: isNumber(precip) ? Math.round(precip) : null,
      windSpeed: isNumber(wind) ? round1(wind) : 0,
    });
  }

  return {
    temperature: round1(current.temperature_2m),
    weatherCode: current.weather_code,
    isDay: current.is_day === 1,
    utcOffsetSeconds: isNumber(data.utc_offset_seconds) ? data.utc_offset_seconds : 0,
    daily: days,
    fetchedAt: fetchedAt.toISOString(),
  };
}

export async function searchCities(query: string, language: string, count: number): Promise<CityResult[]> {
  const url = new URL(GEOCODING_URL);
  url.search = new URLSearchParams({ name: query, count: String(count), language, format: 'json' }).toString();
  const body = (await getJson(url)) as { results?: Array<Record<string, unknown>> };

  return (body.results ?? [])
    .filter(
      (r) =>
        typeof r.name === 'string' && isNumber(r.latitude) && isNumber(r.longitude) && typeof r.timezone === 'string',
    )
    .map((r) => ({
      name: r.name as string,
      admin1: typeof r.admin1 === 'string' ? r.admin1 : null,
      country: typeof r.country === 'string' ? r.country : null,
      countryCode: typeof r.country_code === 'string' ? r.country_code : null,
      latitude: r.latitude as number,
      longitude: r.longitude as number,
      timezone: r.timezone as string,
    }));
}
