import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { OAuth2Client } from 'google-auth-library';
import type { TokenPayload } from 'google-auth-library';
import { UserResponseDto } from '../users/dto/user-response.dto.js';
import { UsersService } from '../users/users.service.js';
import type { AuthResponseDto } from './dto/google-login.dto.js';
import type { JwtPayload } from './jwt-auth.guard.js';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly googleClient: OAuth2Client;
  private readonly googleClientId: string;

  constructor(
    config: ConfigService,
    private readonly jwt: JwtService,
    private readonly users: UsersService,
  ) {
    this.googleClientId = config.getOrThrow<string>('GOOGLE_CLIENT_ID');
    this.googleClient = new OAuth2Client(this.googleClientId);
  }

  async loginWithGoogle(idToken: string): Promise<AuthResponseDto> {
    const { auth } = await this.login(idToken);
    return auth;
  }

  /** Для redirect-режиму: JWT + nonce з Google token (SPA звіряє його зі своїм). */
  async loginWithGoogleRedirect(idToken: string): Promise<{ accessToken: string; nonce?: string }> {
    const { auth, nonce } = await this.login(idToken);
    return { accessToken: auth.accessToken, nonce };
  }

  private async login(idToken: string): Promise<{ auth: AuthResponseDto; nonce?: string }> {
    const payload = await this.verifyGoogleToken(idToken);

    const user = await this.users.upsertFromGoogle({
      googleId: payload.sub,
      email: payload.email!.toLowerCase(),
      name: payload.name ?? payload.email!,
      avatarUrl: payload.picture ?? null,
    });

    const jwtPayload: JwtPayload = { sub: user.id, email: user.email };
    return {
      auth: { accessToken: await this.jwt.signAsync(jwtPayload), user: UserResponseDto.from(user) },
      nonce: payload.nonce,
    };
  }

  private async verifyGoogleToken(idToken: string): Promise<TokenPayload> {
    let payload: TokenPayload | undefined;
    try {
      const ticket = await this.googleClient.verifyIdToken({ idToken, audience: this.googleClientId });
      payload = ticket.getPayload();
    } catch (error) {
      this.logger.warn(`Google idToken rejected: ${(error as Error).message}`);
      throw new UnauthorizedException('Invalid Google token');
    }
    if (!payload?.sub || !payload.email || payload.email_verified !== true) {
      throw new UnauthorizedException('Google account email is not verified');
    }
    return payload;
  }
}
