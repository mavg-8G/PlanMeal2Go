import { createHash, timingSafeEqual } from 'node:crypto';
import { redirect } from '@sveltejs/kit';

export function isUuid(id: string) {
  return /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id);
}

export function field(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === 'string' ? value : '';
}

export function emailAddress(value: string) {
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function timezoneValid(value: string) {
  if (!/^[A-Za-z0-9_+/-]{1,80}$/.test(value)) return false;
  try {
    new Intl.DateTimeFormat('es', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function setupKeyMatches(configured: string | undefined, submitted: string) {
  if (!configured || configured.length < 32 || submitted.length > 256) return false;
  const hash = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(hash(configured), hash(submitted));
}

export function requireUser(locals: App.Locals) {
  if (!locals.user) redirect(303, '/acceso');
  return locals.user;
}
