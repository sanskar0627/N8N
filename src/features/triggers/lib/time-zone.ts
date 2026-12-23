const HOUR_MS = 3_600_000;
const MAX_CACHED_OFFSETS = 5_000;

const formatters = new Map<string, Intl.DateTimeFormat>();
const offsets = new Map<string, number>();

const CURRENT_NAMES: Record<string, string> = {
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Rangoon": "Asia/Yangon",
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Atlantic/Faeroe": "Atlantic/Faroe",
  "Europe/Kiev": "Europe/Kyiv",
  "America/Godthab": "America/Nuuk",
  "Pacific/Truk": "Pacific/Chuuk",
  "Pacific/Ponape": "Pacific/Pohnpei",
};

export const toCurrentTimeZoneName = (timeZone: string) => {
  const name = CURRENT_NAMES[timeZone];
  return name && isValidTimeZone(name) ? name : timeZone;
};

const getFormatter = (timeZone: string) => {
  const cached = formatters.get(timeZone);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    calendar: "gregory",
    numberingSystem: "latn",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  formatters.set(timeZone, formatter);
  return formatter;
};

export const isValidTimeZone = (timeZone: string) => {
  try {
    getFormatter(timeZone);
    return true;
  } catch {
    return false;
  }
};

export const toWallClock = (instant: number, timeZone: string) => {
  const parts: Record<string, number> = {};
  for (const { type, value } of getFormatter(timeZone).formatToParts(instant)) {
    if (type !== "literal") parts[type] = Number(value);
  }
  return Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
};

const measureOffset = (instant: number, timeZone: string) =>
  toWallClock(instant, timeZone) - Math.floor(instant / 1000) * 1000;

const getOffset = (instant: number, timeZone: string) => {
  const quarter = Math.floor(instant / (HOUR_MS / 4));
  const key = `${timeZone}|${quarter}`;
  const cached = offsets.get(key);
  if (cached !== undefined) return cached;
  const offset = measureOffset(instant, timeZone);
  if (offsets.size >= MAX_CACHED_OFFSETS) offsets.clear();
  offsets.set(key, offset);
  return offset;
};

export const createDayResolver = (dayStart: number, timeZone: string) => {
  const before = getOffset(dayStart - 14 * HOUR_MS, timeZone);
  const after = getOffset(dayStart + 38 * HOUR_MS, timeZone);

  return (wallClock: number): { instants: number[]; shifted: number } => {
    const shifted = wallClock - before;
    if (before === after) return { instants: [shifted], shifted };
    const instants = [before, after]
      .map((offset) => wallClock - offset)
      .filter((instant) => getOffset(instant, timeZone) === wallClock - instant)
      .sort((a, b) => a - b);
    return { instants, shifted };
  };
};
