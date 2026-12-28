export const usernameMinLength = 3;
export const usernameMaxLength = 64;
export const usernamePattern = '[A-Za-z0-9._\\-]+';
export const usernameHelp = 'Usa de 3 a 64 caracteres con letras de la A a la Z, números, puntos, guiones o guiones bajos.';

const usernameRegexp = new RegExp(`^${usernamePattern}$`);

export function normalizeUsername(value: string) {
  const username = value.trim();
  return username.length >= usernameMinLength && username.length <= usernameMaxLength
    && usernameRegexp.test(username) ? username.toLowerCase() : null;
}
