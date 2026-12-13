/**
 * Вхід через Google у redirect-режимі (GIS `ux_mode: 'redirect'`): потрібен на мобільних,
 * де popup блокується, і у встановленому PWA. Google надсилає форму
 * (application/x-www-form-urlencoded: credential, g_csrf_token) на POST /api/auth/google/redirect,
 * а бекенд повертає браузер у SPA: /login#token=...&nonce=... або /login#error=...
 * Токен іде у фрагменті (#), тож не потрапляє в логи серверів і в Referer.
 */

export const LOGIN_PAGE = '/login';
export const GOOGLE_CSRF_COOKIE = 'g_csrf_token';

export type LoginRedirect = { token: string; nonce?: string } | { error: string };

export function loginRedirectUrl(result: LoginRedirect): string {
  const params = new URLSearchParams();
  if ('error' in result) {
    params.set('error', result.error);
  } else {
    params.set('token', result.token);
    if (result.nonce) params.set('nonce', result.nonce);
  }
  return `${LOGIN_PAGE}#${params.toString()}`;
}

function readCookie(cookieHeader: string | undefined, name: string): string | undefined {
  for (const part of (cookieHeader ?? '').split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return undefined;
}

/**
 * Double-submit CSRF від Google: якщо браузер надіслав cookie g_csrf_token, вона має збігатися
 * з полем форми. Cookie може не дійти (SameSite при крос-сайтовому POST) — тоді захист від
 * підміненого входу дає nonce, який SPA звіряє зі своїм (див. web/pages/login.vue).
 */
export function googleCsrfMismatch(cookieHeader: string | undefined, bodyToken: unknown): boolean {
  const cookie = readCookie(cookieHeader, GOOGLE_CSRF_COOKIE);
  if (cookie === undefined) return false;
  return typeof bodyToken !== 'string' || bodyToken !== cookie;
}
