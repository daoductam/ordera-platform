import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
  }).format(amount);
}

const DISPLAY_DATE_PATTERN = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/;

/**
 * Chuyển ngày nhập trên UI (DD/MM/YYYY) sang ISO-8601 (YYYY-MM-DD) cho `LocalDate` của backend.
 * Trả về undefined nếu rỗng hoặc sai định dạng.
 */
export function toIsoDate(value?: string): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  if (ISO_DATE_PATTERN.test(trimmed)) return trimmed.slice(0, 10);
  const match = DISPLAY_DATE_PATTERN.exec(trimmed);
  if (!match) return undefined;
  const [, day, month, year] = match;
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

/** Chuyển ISO-8601 (YYYY-MM-DD) từ backend sang DD/MM/YYYY để hiển thị. */
export function toDisplayDate(value?: string): string | undefined {
  const match = value ? ISO_DATE_PATTERN.exec(value) : null;
  if (!match) return value || undefined;
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}

/** Chuẩn hoá SĐT về E.164 (bỏ khoảng trắng), ví dụ "+47 973 62748" -> "+4797362748". */
export function toE164Phone(value: string, defaultCountryCode = "+47"): string {
  const compact = value.replace(/[\s-]/g, "");
  if (!compact) return "";
  return compact.startsWith("+") ? compact : `${defaultCountryCode}${compact}`;
}

export function formatPoints(points: number): string {
  return new Intl.NumberFormat("vi-VN").format(points);
}

