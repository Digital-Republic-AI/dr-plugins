// Also serialized into the page, so it must not reference anything outside its own body.
export function formatBytes(bytes, locale) {
  const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];
  const STEP = 1024;
  const WHOLE_FROM = 100;
  let value = bytes;
  let unit = 0;
  while (value >= STEP && unit < UNITS.length - 1) {
    value /= STEP;
    unit += 1;
  }
  const digits = unit === 0 || value >= WHOLE_FROM ? 0 : 1;
  return value.toLocaleString(locale, { maximumFractionDigits: digits }) + ' ' + UNITS[unit];
}
