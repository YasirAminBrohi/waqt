import { formatInTimeZone, toZonedTime, fromZonedTime } from "date-fns-tz";
import {
  startOfDay,
  endOfDay,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  addMinutes,
} from "date-fns";

export const DEFAULT_TIMEZONE = "Asia/Karachi";
export const DEFAULT_DATE_FORMAT = "dd/MM/yyyy";
export const DEFAULT_TIME_FORMAT = "12h";

export interface LocalePrefs {
  timezone?: string;
  dateFormat?: string;
  timeFormat?: string;
  weekStartsOn?: number;
}

export function getDateFnsFormat(dateFormat?: string): string {
  switch (dateFormat) {
    case "MM/DD/YYYY":
      return "MM/dd/yyyy";
    case "YYYY-MM-DD":
      return "yyyy-MM-dd";
    case "DD/MM/YYYY":
    default:
      return "dd/MM/yyyy";
  }
}

export function formatDate(
  date: Date | string,
  prefs: LocalePrefs = {}
): string {
  const tz = prefs.timezone || DEFAULT_TIMEZONE;
  const fmt = getDateFnsFormat(prefs.dateFormat);
  return formatInTimeZone(new Date(date), tz, fmt);
}

export function formatTime(
  date: Date | string,
  prefs: LocalePrefs = {}
): string {
  const tz = prefs.timezone || DEFAULT_TIMEZONE;
  const fmt = prefs.timeFormat === "24h" ? "HH:mm" : "h:mm a";
  return formatInTimeZone(new Date(date), tz, fmt);
}

export function formatDateTime(
  date: Date | string,
  prefs: LocalePrefs = {}
): string {
  const tz = prefs.timezone || DEFAULT_TIMEZONE;
  const dFmt = getDateFnsFormat(prefs.dateFormat);
  const tFmt = prefs.timeFormat === "24h" ? "HH:mm" : "h:mm a";
  return formatInTimeZone(new Date(date), tz, `${dFmt} ${tFmt}`);
}

export function getTodayDateKey(timezone = DEFAULT_TIMEZONE): string {
  return formatInTimeZone(new Date(), timezone, "yyyy-MM-dd");
}

export function getDateKeyInZone(
  date: Date | string,
  timezone = DEFAULT_TIMEZONE
): string {
  return formatInTimeZone(new Date(date), timezone, "yyyy-MM-dd");
}

export function getDayBoundsUtc(
  date: Date | string,
  timezone = DEFAULT_TIMEZONE
): { start: Date; end: Date } {
  const zoned = toZonedTime(new Date(date), timezone);
  const s = startOfDay(zoned);
  const e = endOfDay(zoned);
  return {
    start: fromZonedTime(s, timezone),
    end: fromZonedTime(e, timezone),
  };
}

export function getWeekBoundsUtc(
  date: Date | string,
  timezone = DEFAULT_TIMEZONE,
  weekStartsOn: 0 | 1 = 1
): { start: Date; end: Date } {
  const zoned = toZonedTime(new Date(date), timezone);
  const s = startOfWeek(zoned, { weekStartsOn });
  const e = endOfWeek(zoned, { weekStartsOn });
  return {
    start: fromZonedTime(s, timezone),
    end: fromZonedTime(e, timezone),
  };
}

export function getMonthBoundsUtc(
  date: Date | string,
  timezone = DEFAULT_TIMEZONE
): { start: Date; end: Date } {
  const zoned = toZonedTime(new Date(date), timezone);
  return {
    start: fromZonedTime(startOfMonth(zoned), timezone),
    end: fromZonedTime(endOfMonth(zoned), timezone),
  };
}

export function getGreeting(timezone = DEFAULT_TIMEZONE): string {
  const hour = Number(formatInTimeZone(new Date(), timezone, "H"));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  if (hour < 21) return "Good evening";
  return "Good night";
}

export function addMinutesUtc(date: Date, minutes: number): Date {
  return addMinutes(date, minutes);
}
