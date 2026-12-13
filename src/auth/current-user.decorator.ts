import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { User } from '../users/user.entity.js';
import type { AuthenticatedRequest } from './jwt-auth.guard.js';

/** Користувач, якого поклав JwtAuthGuard. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): User =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
