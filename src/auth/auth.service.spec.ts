import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import type { UsersService } from '../users/users.service.js';

const USER = { id: '6f1f7a7e-8a43-4c1e-9d3b-0c2b7f1d2a11', email: 'a@b.c', name: 'A', avatarUrl: null, createdAt: new Date() };

describe('AuthService: popup and redirect sign-in issue the same JWT', () => {
  const jwt = new JwtService({ secret: 'x'.repeat(32), signOptions: { algorithm: 'HS256', expiresIn: '7d' } });
  const users = { upsertFromGoogle: vi.fn(async () => USER), findById: vi.fn(async () => USER) } as unknown as UsersService;
  const service = new AuthService(new ConfigService({ GOOGLE_CLIENT_ID: 'client-id' }), jwt, users);
  const payload = { sub: 'google-sub', email: 'A@B.C', email_verified: true, name: 'A', nonce: 'n0nce' };
  vi.spyOn((service as any).googleClient, 'verifyIdToken').mockResolvedValue({ getPayload: () => payload });

  it('returns a token the JwtAuthGuard accepts, plus the Google nonce for the redirect flow', async () => {
    const popup = await service.loginWithGoogle('id-token');
    const redirect = await service.loginWithGoogleRedirect('id-token');
    expect(redirect.nonce).toBe('n0nce');

    for (const token of [popup.accessToken, redirect.accessToken]) {
      const decoded = await jwt.verifyAsync(token);
      expect(decoded).toMatchObject({ sub: USER.id, email: USER.email });
      expect(decoded.exp - decoded.iat).toBe(7 * 24 * 3600);

      const request = { headers: { authorization: `Bearer ${token}` } } as any;
      const ctx = { switchToHttp: () => ({ getRequest: () => request }) } as any;
      await expect(new JwtAuthGuard(jwt, users).canActivate(ctx)).resolves.toBe(true);
      expect(request.user).toBe(USER);
    }
  });
});
