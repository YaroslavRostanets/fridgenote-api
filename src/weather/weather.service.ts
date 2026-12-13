import { Injectable, Logger } from '@nestjs/common';
import { type CityResult, fetchForecast, searchCities, type Weather } from './open-meteo.js';
import { TtlCache } from './ttl-cache.js';

const MINUTE = 60_000;

/** Обгортка над Open-Meteo, щоб у тестах підставляти фейк. */
@Injectable()
export class OpenMeteoClient {
  forecast(latitude: number, longitude: number, timezone: string): Promise<Weather> {
    return fetchForecast(latitude, longitude, timezone);
  }

  searchCities(query: string, language: string, count: number): Promise<CityResult[]> {
    return searchCities(query, language, count);
  }
}

export interface WeatherLocation {
  latitude: number;
  longitude: number;
  timezone: string;
}

/** Координати округлюються до 2 знаків (~1 км): сусідні магніти ділять один запис кешу. */
export function roundCoordinate(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Погода для магнітів з кешем у пам'яті: не частіше одного запиту до Open-Meteo
 * на 30 хв для тих самих (округлених) координат і часового поясу.
 */
@Injectable()
export class WeatherService {
  private readonly logger = new Logger(WeatherService.name);

  private readonly forecasts = new TtlCache<Weather>({
    ttlMs: 30 * MINUTE,
    staleMs: 6 * 60 * MINUTE, // Open-Meteo лежить — краще вчорашній прогноз, ніж «немає даних»
    errorBackoffMs: 2 * MINUTE,
    maxEntries: 5000,
  });

  private readonly cities = new TtlCache<CityResult[]>({
    ttlMs: 24 * 60 * MINUTE,
    staleMs: 0,
    errorBackoffMs: 10_000,
    maxEntries: 2000,
  });

  constructor(private readonly openMeteo: OpenMeteoClient) {}

  /** Прогноз або null, якщо Open-Meteo недоступний і в кеші нічого немає. Ніколи не кидає. */
  forLocation(location: WeatherLocation): Promise<Weather | null> {
    const latitude = roundCoordinate(location.latitude);
    const longitude = roundCoordinate(location.longitude);
    const key = `${latitude.toFixed(2)},${longitude.toFixed(2)},${location.timezone}`;

    return this.forecasts.get(key, async () => {
      try {
        return await this.openMeteo.forecast(latitude, longitude, location.timezone);
      } catch (error) {
        this.logger.warn(`Forecast ${key} failed: ${(error as Error).message}`);
        throw error;
      }
    });
  }

  /** Пошук міст для налаштувань пристрою; null — Open-Meteo недоступний. */
  searchCities(query: string, language = 'uk', count = 8): Promise<CityResult[] | null> {
    const normalized = query.trim().replace(/\s+/g, ' ').toLowerCase();
    return this.cities.get(`${language}:${count}:${normalized}`, () =>
      this.openMeteo.searchCities(normalized, language, count),
    );
  }
}
