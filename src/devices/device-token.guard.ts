import { CanActivate, createParamDecorator, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Request } from 'express';
import { Repository } from 'typeorm';
import { Device } from './device.entity.js';

export const DEVICE_TOKEN_HEADER = 'x-device-token';

export interface DeviceRequest extends Request {
  device: Device;
}

/** Авторизація запитів від ESP32 за заголовком x-device-token. */
@Injectable()
export class DeviceTokenGuard implements CanActivate {
  constructor(@InjectRepository(Device) private readonly devices: Repository<Device>) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<DeviceRequest>();
    const token = request.headers[DEVICE_TOKEN_HEADER];
    if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) {
      throw new UnauthorizedException('Missing or malformed x-device-token');
    }

    const device = await this.devices.findOneBy({ deviceToken: token });
    if (!device) {
      throw new UnauthorizedException('Unknown device token');
    }
    request.device = device;
    return true;
  }
}

/** Пристрій, якого поклав DeviceTokenGuard. */
export const CurrentDevice = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Device =>
    context.switchToHttp().getRequest<DeviceRequest>().device,
);
