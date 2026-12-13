import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import type { User } from '../users/user.entity.js';
import { CurrentDevice, DeviceTokenGuard } from './device-token.guard.js';
import type { Device } from './device.entity.js';
import { DevicesService } from './devices.service.js';
import {
  DeviceResponseDto,
  PairDeviceDto,
  RegisterDeviceDto,
  RegisterDeviceResponseDto,
  ResetPairingResponseDto,
  UpdateDeviceDto,
} from './dto/devices.dto.js';

@ApiTags('devices')
@Controller('devices')
export class DevicesController {
  constructor(private readonly devices: DevicesService) {}

  // ----------------------------- ESP32 -----------------------------

  @Post('register')
  @HttpCode(200)
  @ApiOperation({ summary: '[ESP32] Реєстрація за hardwareId (ідемпотентна)' })
  @ApiOkResponse({ type: RegisterDeviceResponseDto })
  register(@Body() dto: RegisterDeviceDto): Promise<RegisterDeviceResponseDto> {
    const { hardwareId, ...display } = dto;
    return this.devices.register(hardwareId, display);
  }

  @Post('reset-pairing')
  @HttpCode(200)
  @UseGuards(DeviceTokenGuard)
  @ApiSecurity('device-token')
  @ApiOperation({ summary: '[ESP32] Повне скидання: прибрати всі акаунти й нотатки, видати новий pairingCode' })
  @ApiOkResponse({ type: ResetPairingResponseDto })
  @ApiUnauthorizedResponse({ description: 'Невалідний x-device-token' })
  resetPairing(@CurrentDevice() device: Device): Promise<ResetPairingResponseDto> {
    return this.devices.resetPairing(device);
  }

  // ----------------------------- Користувач -----------------------------

  @Post('pair')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Додати пристрій у свій акаунт за кодом з QR (кілька людей можуть додати один магніт); name і місто погоди необов’язкові',
  })
  @ApiOkResponse({ type: DeviceResponseDto })
  @ApiNotFoundResponse({ description: 'Код не існує' })
  async pair(@CurrentUser() user: User, @Body() dto: PairDeviceDto): Promise<DeviceResponseDto> {
    return DeviceResponseDto.from(await this.devices.addByCode(user, dto));
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Пристрої користувача з останньою телеметрією' })
  @ApiOkResponse({ type: DeviceResponseDto, isArray: true })
  async list(@CurrentUser() user: User): Promise<DeviceResponseDto[]> {
    const now = new Date();
    return (await this.devices.listForUser(user)).map((d) => DeviceResponseDto.from(d, now));
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Один пристрій користувача' })
  @ApiOkResponse({ type: DeviceResponseDto })
  @ApiNotFoundResponse()
  async getOne(
    @CurrentUser() user: User,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<DeviceResponseDto> {
    return DeviceResponseDto.from(await this.devices.getForUser(user, id));
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Змінити назву або місто погоди (для всіх, хто додав магніт)' })
  @ApiOkResponse({ type: DeviceResponseDto })
  @ApiNotFoundResponse()
  async update(
    @CurrentUser() user: User,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateDeviceDto,
  ): Promise<DeviceResponseDto> {
    return DeviceResponseDto.from(await this.devices.updateForUser(user, id, dto));
  }

  @Delete(':id')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Прибрати пристрій зі свого акаунту (в інших людей він лишається)' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  async remove(
    @CurrentUser() user: User,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<void> {
    await this.devices.removeFromUser(user, id);
  }
}
