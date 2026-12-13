import { Body, Controller, Get, Headers, HttpCode, Logger, Post, Redirect, UnauthorizedException, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { UserResponseDto } from '../users/dto/user-response.dto.js';
import type { User } from '../users/user.entity.js';
import { AuthService } from './auth.service.js';
import { CurrentUser } from './current-user.decorator.js';
import { googleCsrfMismatch, loginRedirectUrl } from './google-redirect.js';
import { AuthResponseDto, GoogleLoginDto } from './dto/google-login.dto.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(private readonly auth: AuthService) {}

  @Post('google')
  @HttpCode(200)
  @ApiOperation({ summary: 'Вхід через Google: idToken -> JWT + профіль (upsert користувача)' })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiUnauthorizedResponse({ description: 'Невалідний або неверифікований Google token' })
  login(@Body() dto: GoogleLoginDto): Promise<AuthResponseDto> {
    return this.auth.loginWithGoogle(dto.idToken);
  }

  /**
   * Redirect-режим Google Sign-In (мобільні браузери, PWA): Google надсилає форму сюди,
   * відповідь — 303 на /login#token=... (або /login#error=...), ніколи не JSON.
   * Тіло — звичайний об'єкт (не DTO): Google може додати поля, а глобальний ValidationPipe
   * з forbidNonWhitelisted відхилив би їх; поля перевіряються тут.
   */
  @Post('google/redirect')
  @Redirect()
  @ApiConsumes('application/x-www-form-urlencoded')
  @ApiOperation({ summary: 'Вхід через Google (redirect-режим): форма від Google -> 303 на /login#token=...' })
  @ApiResponse({ status: 303, description: 'Location: /login#token=<JWT>&nonce=<nonce> або /login#error=<текст>' })
  async loginRedirect(
    @Body() body: Record<string, unknown>,
    @Headers('cookie') cookie: string | undefined,
  ): Promise<{ url: string; statusCode: number }> {
    const redirect = (url: string) => ({ url, statusCode: 303 });
    const credential = body?.credential;
    if (typeof credential !== 'string' || !credential) {
      return redirect(loginRedirectUrl({ error: 'Google не передав дані входу. Спробуй ще раз.' }));
    }
    if (googleCsrfMismatch(cookie, body.g_csrf_token)) {
      this.logger.warn('Google redirect login: g_csrf_token mismatch');
      return redirect(loginRedirectUrl({ error: 'Не вдалося перевірити запит входу (CSRF). Онови сторінку й спробуй ще раз.' }));
    }
    try {
      const { accessToken, nonce } = await this.auth.loginWithGoogleRedirect(credential);
      return redirect(loginRedirectUrl({ token: accessToken, nonce }));
    } catch (error) {
      const message =
        error instanceof UnauthorizedException ? `Google-вхід не підтверджено: ${error.message}` : 'Сервер не зміг завершити вхід. Спробуй пізніше.';
      if (!(error instanceof UnauthorizedException)) this.logger.error(`Google redirect login failed: ${(error as Error).message}`);
      return redirect(loginRedirectUrl({ error: message }));
    }
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Профіль поточного користувача' })
  @ApiOkResponse({ type: UserResponseDto })
  me(@CurrentUser() user: User): UserResponseDto {
    return UserResponseDto.from(user);
  }
}
