import { Module } from '@nestjs/common';
import { WeatherController } from './weather.controller.js';
import { OpenMeteoClient, WeatherService } from './weather.service.js';

/** Погода з Open-Meteo з кешем у пам'яті; магніт отримує її в /devices/sync. JwtAuthGuard — з глобального AuthModule. */
@Module({
  controllers: [WeatherController],
  providers: [WeatherService, OpenMeteoClient],
  exports: [WeatherService],
})
export class WeatherModule {}
