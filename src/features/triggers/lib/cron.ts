export type CronFields = {
  minutes: number[];
  hours: number[];
  days: number[];
  months: number[];
  weekdays: number[];
  lastDay: boolean;
  anyDay: boolean;
  anyWeekday: boolean;
  followsClock: boolean;
};

export class CronError extends Error {}

const MONTH_NAMES = "jan feb mar apr may jun jul aug sep oct nov dec".split(
  " ",
);
const WEEKDAY_NAMES = "sun mon tue wed thu fri sat".split(" ");

type FieldRule = {
  label: string;
  min: number;
  max: number;
  names?: string[];
  nameOffset?: number;
};

const RULES: Record<string, FieldRule> = {
  minute: { label: "minute", min: 0, max: 59 },
  hour: { label: "hour", min: 0, max: 23 },
  day: { label: "day of the month", min: 1, max: 31 },
  month: {
    label: "month",
    min: 1,
    max: 12,
    names: MONTH_NAMES,
    nameOffset: 1,
  },
  weekday: {
    label: "day of the week",
    min: 0,
    max: 7,
    names: WEEKDAY_NAMES,
    nameOffset: 0,
  },
};

const parseNumber = (text: string, rule: FieldRule) => {
  const named = rule.names?.indexOf(text.toLowerCase()) ?? -1;
  const value =
    named >= 0
      ? named + (rule.nameOffset ?? 0)
      : /^\d{1,2}$/.test(text)
        ? Number(text)
        : Number.NaN;
  if (!(value >= rule.min && value <= rule.max)) {
    throw new CronError(
      `"${text}" isn't a valid ${rule.label}. Use ${rule.min} to ${rule.max}`,
    );
  }
  return value;
};

const parseField = (field: string, rule: FieldRule) => {
  const values = new Set<number>();
  for (const part of field.split(",")) {
    const [range, step, ...extra] = part.split("/");
    if (
      !range ||
      extra.length > 0 ||
      (step !== undefined && !/^[1-9]\d?$/.test(step))
    ) {
      throw new CronError(`"${part}" isn't a valid ${rule.label}`);
    }

    let from = rule.min;
    let to = rule.max;
    if (range !== "*") {
      const [first, last, ...rest] = range.split("-");
      if (rest.length > 0) {
        throw new CronError(`"${part}" isn't a valid ${rule.label}`);
      }
      from = parseNumber(first, rule);
      if (last !== undefined) {
        to = parseNumber(last, rule);
      } else if (step === undefined) {
        to = from;
      }
      if (to < from) {
        throw new CronError(
          `"${range}" goes backwards. Start the ${rule.label} range with the smaller value`,
        );
      }
    }

    for (let value = from; value <= to; value += Number(step ?? 1)) {
      values.add(value);
    }
  }
  return [...values].sort((a, b) => a - b);
};

export const parseCron = (expression: string): CronFields => {
  const fields = expression.trim().split(/\s+/);
  if (fields.length !== 5) {
    throw new CronError(
      "Use five parts: minute, hour, day of the month, month, day of the week",
    );
  }

  const [minute, hour, day, month, weekday] = fields;
  const lastDay = day.toUpperCase() === "L";
  return {
    minutes: parseField(minute, RULES.minute),
    hours: parseField(hour, RULES.hour),
    days: lastDay ? [] : parseField(day, RULES.day),
    months: parseField(month, RULES.month),
    weekdays: [
      ...new Set(parseField(weekday, RULES.weekday).map((value) => value % 7)),
    ].sort((a, b) => a - b),
    lastDay,
    anyDay: day.startsWith("*"),
    anyWeekday: weekday.startsWith("*"),
    followsClock: !hour.startsWith("*"),
  };
};

export const getSmallestGapMinutes = ({ minutes, hours }: CronFields) => {
  let smallest = 24 * 60;
  for (let index = 1; index < minutes.length; index++) {
    smallest = Math.min(smallest, minutes[index] - minutes[index - 1]);
  }
  const wrap = 60 - minutes[minutes.length - 1] + minutes[0];
  for (let index = 0; index < hours.length; index++) {
    const next = index + 1 < hours.length ? hours[index + 1] : hours[0] + 24;
    smallest = Math.min(smallest, (next - hours[index] - 1) * 60 + wrap);
  }
  return smallest;
};
