/**
 * Format a date for display
 */
export function formatDate(date: Date, locale = 'en-US'): string {
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    // Frontmatter dates (2026-11-03) parse as UTC midnight. Format in UTC so
    // they don't render as the previous day in timezones west of Greenwich.
    timeZone: 'UTC',
  }).format(date);
}

const WORDS_PER_MINUTE = 200;
const HAN_CHARS_PER_MINUTE = 300;
const HAN_CHAR = /\p{Script=Han}/gu;
const WORD = /[\p{L}\p{N}]+(?:['’_-][\p{L}\p{N}]+)*/gu;

/**
 * Calculate reading time (minutes) for content, e.g. a collection entry's `body`.
 * Han characters are counted individually (Chinese has no spaces between
 * words), and Latin/number words are counted separately, so mixed Chinese and
 * English text is estimated from both.
 */
export function getReadingTime(content: string): number {
  const text = content.normalize('NFC');
  const hanChars = text.match(HAN_CHAR)?.length ?? 0;
  const words = text.replace(HAN_CHAR, ' ').match(WORD)?.length ?? 0;
  const minutes = hanChars / HAN_CHARS_PER_MINUTE + words / WORDS_PER_MINUTE;
  return Math.max(1, Math.ceil(minutes));
}

/**
 * Generate a unique ID
 */
export function generateId(prefix = 'id'): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Check if a URL is external
 */
export function isExternalUrl(url: string): boolean {
  return url.startsWith('http://') || url.startsWith('https://');
}
