import { appError } from "./auth";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_LOAN_DAYS = 30;

export function todayUtc(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function daysBetween(start: string, end: string): number {
  return Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000);
}

function isValidDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

// Allows "yesterday" in UTC so borrowers ahead of UTC can still request for their today.
export function validateLoanRange(startDate: string, endDate: string, now = Date.now()) {
  if (!isValidDate(startDate) || !isValidDate(endDate)) throw appError("INVALID", "Dates must be valid YYYY-MM-DD dates.");
  if (endDate < startDate) throw appError("INVALID", "The end date must be on or after the start date.");
  if (daysBetween(todayUtc(now), startDate) < -1) throw appError("INVALID", "The start date can't be in the past.");
  if (daysBetween(startDate, endDate) + 1 > MAX_LOAN_DAYS) {
    throw appError("INVALID", `Loans can last at most ${MAX_LOAN_DAYS} days.`);
  }
}

export function rangesOverlap(a: { startDate: string; endDate: string }, b: { startDate: string; endDate: string }) {
  return a.startDate <= b.endDate && b.startDate <= a.endDate;
}
