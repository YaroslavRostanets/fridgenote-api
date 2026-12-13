import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import type { User } from '../users/user.entity.js';
import { CreateNoteDto, NoteHistoryItemDto, NoteMetaDto, NotesHistoryQueryDto } from './dto/notes.dto.js';
import { NotesService } from './notes.service.js';

@ApiTags('notes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('devices')
export class UserNotesController {
  constructor(private readonly notes: NotesService) {}

  @Post(':id/notes')
  @ApiOperation({ summary: 'Надіслати нотатку (2 канали 400x300, 1 bpp, Base64) на свій пристрій' })
  @ApiCreatedResponse({ type: NoteMetaDto })
  @ApiBadRequestResponse({ description: 'Канал не є Base64 рівно 15000 байт' })
  @ApiNotFoundResponse({ description: 'Пристрій не існує або не доданий у твій акаунт' })
  async create(
    @CurrentUser() user: User,
    @Param('id', new ParseUUIDPipe({ version: '4' })) deviceId: string,
    @Body() dto: CreateNoteDto,
  ): Promise<NoteMetaDto> {
    return NoteMetaDto.from(await this.notes.createForUser(user, deviceId, dto));
  }

  @Get(':id/notes')
  @ApiOperation({ summary: 'Історія нотаток пристрою (нові спочатку) з бітмапами для прев’ю' })
  @ApiOkResponse({ type: NoteHistoryItemDto, isArray: true })
  @ApiNotFoundResponse({ description: 'Пристрій не існує або не доданий у твій акаунт' })
  async history(
    @CurrentUser() user: User,
    @Param('id', new ParseUUIDPipe({ version: '4' })) deviceId: string,
    @Query() query: NotesHistoryQueryDto,
  ): Promise<NoteHistoryItemDto[]> {
    const notes = await this.notes.historyForUser(user, deviceId, query.limit);
    return notes.map((n) => NoteHistoryItemDto.from(n));
  }
}
