import type { Lang } from '@/src/i18n';

/**
 * Returns the localized value of `field` from `obj.translations[lang]`,
 * falling back to obj[field] (English seed) when a translation is missing
 * (e.g. user-submitted places).
 */
export function localized<T extends Record<string, any>>(
  obj: T | null | undefined,
  lang: Lang,
  field: string,
): string {
  if (!obj) return '';
  const t = obj.translations?.[lang]?.[field];
  if (typeof t === 'string' && t.length > 0) return t;
  return obj[field] ?? '';
}
