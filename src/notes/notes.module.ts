import { Module } from '@nestjs/common';
import { DevicesModule } from '../devices/devices.module.js';
import { WeatherModule } from '../weather/weather.module.js';
import { DeviceSyncController } from './device-sync.controller.js';
import { NotesService } from './notes.service.js';
import { UserNotesController } from './user-notes.controller.js';

/** Telemetry & Notes: двоетапний синк ESP32 і надсилання нотаток користувачем. */
@Module({
  imports: [DevicesModule, WeatherModule], // Repository<Device>, Repository<Note>, DeviceTokenGuard; WeatherService
  controllers: [DeviceSyncController, UserNotesController],
  providers: [NotesService],
})
export class NotesModule {}
