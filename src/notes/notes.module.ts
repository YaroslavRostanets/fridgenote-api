import { Module } from '@nestjs/common';
import { DevicesModule } from '../devices/devices.module.js';
import { WeatherModule } from '../weather/weather.module.js';
import { DeviceMessagesController, DeviceSyncController } from './device-sync.controller.js';
import { NotesService } from './notes.service.js';
import { UserNotesController } from './user-notes.controller.js';

/** Telemetry & Notes: синк ESP32 з чергою непрочитаних і надсилання нотаток користувачем. */
@Module({
  imports: [DevicesModule, WeatherModule], // Repository<Device>, Repository<Note>, DeviceTokenGuard; WeatherService
  controllers: [DeviceSyncController, DeviceMessagesController, UserNotesController],
  providers: [NotesService],
})
export class NotesModule {}
