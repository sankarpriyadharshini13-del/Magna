/**
 * Phone number normalization and matching helpers shared between client forms and server auth routes.
 */

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

/** Normalize a phone string for storage: keeps a leading '+' if provided, otherwise digits only. */
export function normalizePhone(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const digits = digitsOnly(trimmed);
  if (!digits) return "";
  return trimmed.startsWith("+") ? `+${digits}` : digits;
}

/** True when the input contains a plausible phone number (10 to 15 digits). */
export function isValidPhone(value: string): boolean {
  const len = digitsOnly(value).length;
  return len >= 10 && len <= 15;
}

/**
 * Match two phone numbers even if one includes a country code (e.g. +91 98765 43210 vs 9876543210).
 */
export function phoneMatches(stored: string | null | undefined, input: string): boolean {
  if (!stored) return false;
  const a = digitsOnly(stored);
  const b = digitsOnly(input);
  if (!a || !b) return false;
  if (a === b) return true;
  return a.length >= 10 && b.length >= 10 && a.slice(-10) === b.slice(-10);
}
