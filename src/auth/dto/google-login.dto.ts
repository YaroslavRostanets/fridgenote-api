import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';
import { UserResponseDto } from '../../users/dto/user-response.dto.js';

export class GoogleLoginDto {
  @ApiProperty({ description: 'Google ID token (credential з Google Identity Services)' })
  @IsString()
  @IsNotEmpty()
  idToken: string;
}

export class AuthResponseDto {
  @ApiProperty({ description: 'JWT для заголовка Authorization: Bearer <token>' })
  accessToken: string;

  @ApiProperty({ type: UserResponseDto })
  user: UserResponseDto;
}
