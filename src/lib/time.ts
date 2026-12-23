import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";

dayjs.extend(utc);
dayjs.extend(timezone);

export const SRI_LANKA_TZ = "Asia/Colombo";

export function nowColombo() {
  return dayjs().tz(SRI_LANKA_TZ);
}

export function toColombo(date: Date | string | number) {
  return dayjs(date).tz(SRI_LANKA_TZ);
}

export function formatColomboDate(date: Date | string | number): string {
  return dayjs(date).tz(SRI_LANKA_TZ).format("YYYY-MM-DD");
}

export function formatColomboTime(date: Date | string | number): string {
  return dayjs(date).tz(SRI_LANKA_TZ).format("hh:mm:ss A");
}

export function formatColomboDateTime(date: Date | string | number): string {
  return dayjs(date).tz(SRI_LANKA_TZ).format("YYYY-MM-DD hh:mm A");
}

export function getColomboTodayRange(): { start: Date; end: Date; dateStr: string } {
  const start = dayjs().tz(SRI_LANKA_TZ).startOf("day");
  const end = dayjs().tz(SRI_LANKA_TZ).endOf("day");
  return {
    start: start.toDate(),
    end: end.toDate(),
    dateStr: start.format("YYYY-MM-DD"),
  };
}

