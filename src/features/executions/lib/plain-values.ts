const PLAIN_NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d{1,3})?$/i;
const GROUPED_NUMBER = /^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/;
const ISO_DATE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?) ?(Z|[+-]\d{2}:?\d{2})?)?$/;
const MONTH_NAME = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i;
const TIME_ZONE = /(?:\bGMT|\bUTC|\bZ|[+-]\d{2}:?\d{2})\s*(?:\(.*\))?$/;

export const TRUE_WORDS = new Set(["true", "yes", "y", "on", "1"]);
export const FALSE_WORDS = new Set(["false", "no", "n", "off", "0", ""]);

export const parseNumber = (value: string) => {
  if (PLAIN_NUMBER.test(value)) return Number(value);
  return GROUPED_NUMBER.test(value) ? Number(value.replaceAll(",", "")) : null;
};

export const parseYesNo = (value: string): boolean | null => {
  const word = value.trim().toLowerCase();
  if (TRUE_WORDS.has(word)) return true;
  return FALSE_WORDS.has(word) ? false : null;
};

const isRealDay = (year: number, month: number, day: number) => {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

const twoDigits = (value: number) => String(value).padStart(2, "0");

const MAX_DATE_LENGTH = 100;

export const parseDate = (value: string): string | null => {
  if (value.length > MAX_DATE_LENGTH) return null;
  const iso = value.match(ISO_DATE);
  if (iso) {
    const [, year, month, day, time, zone] = iso;
    if (!isRealDay(Number(year), Number(month), Number(day))) return null;
    const date = `${year}-${month}-${day}`;
    if (!time) return date;
    const written = `${date}T${time}${zone ?? ""}`;
    return Number.isNaN(Date.parse(written)) ? null : written;
  }

  if (!MONTH_NAME.test(value) || !/\d{4}/.test(value)) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return TIME_ZONE.test(value)
    ? date.toISOString()
    : `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
};

export const splitList = (value: string) => [
  ...new Set(
    value
      .split(/[,\n]/)
      .map((entry) => entry.trim())
      .filter(Boolean),
  ),
];
