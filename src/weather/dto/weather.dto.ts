import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';
import type { CityResult, DailyForecast, Weather } from '../open-meteo.js';

export class CitySearchQueryDto {
  @ApiProperty({ example: 'Львів', minLength: 2, maxLength: 80 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(2, 80)
  query: string;
}

export class CityDto implements CityResult {
  @ApiProperty({ example: 'Львів' }) name: string;
  @ApiProperty({ type: String, nullable: true, example: 'Львівська область' }) admin1: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'Україна' }) country: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'UA' }) countryCode: string | null;
  @ApiProperty({ example: 49.8383 }) latitude: number;
  @ApiProperty({ example: 24.0232 }) longitude: number;
  @ApiProperty({ example: 'Europe/Kyiv' }) timezone: string;
}

export class DailyForecastDto implements DailyForecast {
  @ApiProperty({ example: '2026-12-14', description: 'Дата в часовому поясі пристрою' }) date: string;
  @ApiProperty({ example: 3, description: 'WMO weather code' }) weatherCode: number;
  @ApiProperty({ example: -4.2, description: '°C' }) tempMin: number;
  @ApiProperty({ example: 1.3, description: '°C' }) tempMax: number;
  @ApiProperty({ type: Number, nullable: true, example: 40, description: '%' }) precipProb: number | null;
  @ApiProperty({ example: 5.1, description: 'м/с' }) windSpeed: number;
}

export class WeatherDto implements Weather {
  @ApiProperty({ example: -1.5, description: '°C' }) temperature: number;
  @ApiProperty({ example: 2, description: 'WMO weather code' }) weatherCode: number;
  @ApiProperty() isDay: boolean;
  @ApiProperty({ example: 7200, description: 'Поточне зміщення часового поясу пристрою від UTC, с' })
  utcOffsetSeconds: number;
  @ApiProperty({ type: DailyForecastDto, isArray: true, description: 'Завтра і ще 2 дні' }) daily: DailyForecastDto[];
  @ApiProperty({ description: 'Коли бекенд отримав дані від Open-Meteo (кеш до 30 хв)' }) fetchedAt: string;
}
