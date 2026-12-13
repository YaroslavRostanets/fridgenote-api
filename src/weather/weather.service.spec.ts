import { OpenMeteoError, parseForecast, type Weather } from './open-meteo.js';
import { TtlCache } from './ttl-cache.js';
import { type OpenMeteoClient, WeatherService } from './weather.service.js';

const MINUTE = 60_000;

const WEATHER: Weather = {
  temperature: -1.5,
  weatherCode: 2,
  isDay: true,
  utcOffsetSeconds: 7200,
  daily: [],
  fetchedAt: '2026-12-13T10:00:00.000Z',
};

function openMeteoBody() {
  return {
    utc_offset_seconds: 7200,
    current: { temperature_2m: -1.54, weather_code: 3, is_day: 0 },
    daily: {
      time: ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'],
      weather_code: [3, 61, 71, 0],
      temperature_2m_max: [1, 2.26, -0.5, 4],
      temperature_2m_min: [-3, -1.04, -6.66, -2],
      precipitation_probability_max: [10, 80, null, 5],
      wind_speed_10m_max: [3, 5.55, 7, 2.1],
    },
  };
}

describe('parseForecast', () => {
  it('returns current weather and days 1..3 (without today)', () => {
    const weather = parseForecast(openMeteoBody(), new Date('2026-12-13T10:00:00Z'));

    expect(weather).toMatchObject({ temperature: -1.5, weatherCode: 3, isDay: false, utcOffsetSeconds: 7200 });
    expect(weather.daily.map((d) => d.date)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16']);
    expect(weather.daily[0]).toEqual({
      date: '2026-12-14',
      weatherCode: 61,
      tempMin: -1,
      tempMax: 2.3,
      precipProb: 80,
      windSpeed: 5.6,
    });
    expect(weather.daily[1].precipProb).toBeNull();
  });

  it('rejects a response without current weather or with a short forecast', () => {
    expect(() => parseForecast({})).toThrow(OpenMeteoError);
    const short = openMeteoBody();
    short.daily.time = short.daily.time.slice(0, 3);
    expect(() => parseForecast(short)).toThrow(OpenMeteoError);
  });
});

describe('TtlCache', () => {
  const options = { ttlMs: 30 * MINUTE, staleMs: 60 * MINUTE, errorBackoffMs: 2 * MINUTE, maxEntries: 2 };

  it('loads once while fresh and shares an in-flight load', async () => {
    let now = 0;
    const cache = new TtlCache<number>(options, () => now);
    const load = vi.fn(async () => 1);

    await Promise.all([cache.get('a', load), cache.get('a', load)]);
    now = 29 * MINUTE;
    expect(await cache.get('a', load)).toBe(1);
    expect(load).toHaveBeenCalledTimes(1);

    now = 31 * MINUTE;
    await cache.get('a', load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('serves the stale value when the source fails and backs off', async () => {
    let now = 0;
    const cache = new TtlCache<number>(options, () => now);
    await cache.get('a', async () => 1);

    now = 40 * MINUTE;
    const failing = vi.fn(async () => {
      throw new Error('down');
    });
    expect(await cache.get('a', failing)).toBe(1);
    expect(await cache.get('a', failing)).toBe(1); // backoff: джерело не смикаємо
    expect(failing).toHaveBeenCalledTimes(1);

    now = 2 * 60 * MINUTE; // за межами staleMs
    expect(await cache.get('a', failing)).toBeNull();
  });

  it('evicts the oldest key', async () => {
    const cache = new TtlCache<number>(options, () => 0);
    await cache.get('a', async () => 1);
    await cache.get('b', async () => 2);
    await cache.get('c', async () => 3);
    expect(cache.size).toBe(2);
    const reload = vi.fn(async () => 10);
    expect(await cache.get('a', reload)).toBe(10);
  });
});

describe('WeatherService', () => {
  function setup() {
    const client = {
      forecast: vi.fn(async () => WEATHER),
      searchCities: vi.fn(async () => []),
    };
    return { client, service: new WeatherService(client as unknown as OpenMeteoClient) };
  }

  it('shares one Open-Meteo request between nearby devices (coordinates rounded to 2 decimals)', async () => {
    const { client, service } = setup();

    expect(await service.forLocation({ latitude: 50.4501, longitude: 30.5234, timezone: 'Europe/Kyiv' })).toBe(WEATHER);
    await service.forLocation({ latitude: 50.4489, longitude: 30.5249, timezone: 'Europe/Kyiv' });

    expect(client.forecast).toHaveBeenCalledTimes(1);
    expect(client.forecast).toHaveBeenCalledWith(50.45, 30.52, 'Europe/Kyiv');
  });

  it('returns null instead of throwing when Open-Meteo is down and nothing is cached', async () => {
    const { client, service } = setup();
    client.forecast.mockRejectedValueOnce(new OpenMeteoError('Open-Meteo HTTP 503'));

    await expect(service.forLocation({ latitude: 1, longitude: 2, timezone: 'UTC' })).resolves.toBeNull();
  });
});
