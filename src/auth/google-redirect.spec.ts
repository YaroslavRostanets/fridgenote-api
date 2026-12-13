import { googleCsrfMismatch, loginRedirectUrl } from './google-redirect.js';

describe('loginRedirectUrl', () => {
  it('puts the token and nonce into the fragment', () => {
    expect(loginRedirectUrl({ token: 'a.b.c', nonce: 'xyz' })).toBe('/login#token=a.b.c&nonce=xyz');
  });

  it('encodes error text', () => {
    const url = loginRedirectUrl({ error: 'Помилка & ще' });
    expect(new URLSearchParams(url.split('#')[1]).get('error')).toBe('Помилка & ще');
  });
});

describe('googleCsrfMismatch', () => {
  it('passes when the cookie matches the form field', () => {
    expect(googleCsrfMismatch('a=1; g_csrf_token=tok', 'tok')).toBe(false);
  });

  it('fails when the cookie differs or the field is missing', () => {
    expect(googleCsrfMismatch('g_csrf_token=tok', 'other')).toBe(true);
    expect(googleCsrfMismatch('g_csrf_token=tok', undefined)).toBe(true);
  });

  it('tolerates a missing cookie (cross-site POST) — the SPA checks the nonce instead', () => {
    expect(googleCsrfMismatch(undefined, 'tok')).toBe(false);
  });
});
