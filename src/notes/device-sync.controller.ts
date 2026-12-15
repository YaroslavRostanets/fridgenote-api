import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentDevice, DeviceTokenGuard } from '../devices/device-token.guard.js';
import type { Device } from '../devices/device.entity.js';
import { MarkReadDto, MarkReadResponseDto, NoteBitmapDto, NoteMetaDto, SyncDto, SyncResponseDto } from './dto/notes.dto.js';
import { NotesService } from './notes.service.js';

/** Ендпоїнти для ESP32 (заголовок x-device-token). */
@ApiTags('device-sync')
@ApiSecurity('device-token')
@UseGuards(DeviceTokenGuard)
@Controller('devices')
export class DeviceSyncController {
  constructor(private readonly notes: NotesService) {}

  @Post('sync')
  @HttpCode(200)
  @ApiOperation({ summary: '[ESP32] Телеметрія + погода + непрочитані нотатки з бітмапами (до 10), позначає їх доставленими' })
  @ApiOkResponse({ type: SyncResponseDto })
  sync(@CurrentDevice() device: Device, @Body() dto: SyncDto): Promise<SyncResponseDto> {
    return this.notes.sync(device, dto);
  }

  // Статичні маршрути оголошені ДО notes/:noteId

  @Get('notes/latest')
  @ApiOperation({ summary: '[ESP32] Остання нотатка (бітмапи), позначає як доставлену' })
  @ApiOkResponse({ type: NoteBitmapDto })
  @ApiNotFoundResponse({ description: 'Нотаток ще немає' })
  async latest(@CurrentDevice() device: Device): Promise<NoteBitmapDto> {
    return NoteBitmapDto.from(await this.notes.takeLatest(device));
  }

  @Get('notes/recent')
  @ApiOperation({ summary: `[ESP32] Метадані останніх 3 нотаток` })
  @ApiOkResponse({ type: NoteMetaDto, isArray: true })
  async recent(@CurrentDevice() device: Device): Promise<NoteMetaDto[]> {
    return (await this.notes.recent(device)).map((n) => NoteMetaDto.from(n));
  }

  @Get('notes/:noteId')
  @ApiOperation({ summary: '[ESP32] Конкретна нотатка (бітмапи), позначає як доставлену' })
  @ApiOkResponse({ type: NoteBitmapDto })
  @ApiNotFoundResponse()
  async byId(
    @CurrentDevice() device: Device,
    @Param('noteId', new ParseUUIDPipe({ version: '4' })) noteId: string,
  ): Promise<NoteBitmapDto> {
    return NoteBitmapDto.from(await this.notes.takeById(device, noteId));
  }
}

/** Підтвердження прочитання від ESP32 (той самий x-device-token). */
@ApiTags('device-sync')
@ApiSecurity('device-token')
@UseGuards(DeviceTokenGuard)
@Controller('device/messages')
export class DeviceMessagesController {
  constructor(private readonly notes: NotesService) {}

  @Post('read')
  @HttpCode(200)
  @ApiOperation({ summary: '[ESP32] Нотатки прогорнули кнопкою — позначити прочитаними (ідемпотентно, чужі id ігноруються)' })
  @ApiOkResponse({ type: MarkReadResponseDto })
  async read(@CurrentDevice() device: Device, @Body() dto: MarkReadDto): Promise<MarkReadResponseDto> {
    return { updated: await this.notes.markRead(device, dto.messageIds) };
  }
}
