import { apiRequest } from "@/lib/apiClient";
import {
  APP_TIME_ZONE,
  extractDateAndTimeInZone,
} from "@/features/schedules/utils/scheduleDates";

export const REPORT_PERIOD_OPTIONS = [
  { id: "cycle", label: "Ciclo atual" },
  { id: "current_month", label: "Mês atual" },
  { id: "last_30_days", label: "Últimos 30 dias" },
  { id: "last_90_days", label: "Últimos 90 dias" },
  { id: "last_6_months", label: "Últimos 6 meses" },
];

export const HISTORY_MONTH_OPTIONS = [
  { value: 3, label: "3 meses" },
  { value: 6, label: "6 meses" },
  { value: 12, label: "12 meses" },
];

const SHORT_MONTH_LABELS_PT = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

const WEEKDAY_LABELS_PT = {
  SUNDAY: "Domingo",
  MONDAY: "Segunda",
  TUESDAY: "Terça",
  WEDNESDAY: "Quarta",
  THURSDAY: "Quinta",
  FRIDAY: "Sexta",
  SATURDAY: "Sábado",
};

const PERIOD_LABELS_PT = {
  morning: "Manhã",
  afternoon: "Tarde",
  night: "Noite",
};

export function formatShortMonthPt(yearMonth) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(yearMonth ?? ""));
  if (!match) return String(yearMonth ?? "");
  const idx = Number(match[2]) - 1;
  return SHORT_MONTH_LABELS_PT[idx] || yearMonth;
}

export function formatMonthYearPt(yearMonth) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(yearMonth ?? ""));
  if (!match) return String(yearMonth ?? "");
  const label = SHORT_MONTH_LABELS_PT[Number(match[2]) - 1] || match[2];
  return `${label}/${match[1].slice(2)}`;
}

export function formatWeekdayPt(weekday) {
  return WEEKDAY_LABELS_PT[weekday] || weekday;
}

export function formatDayPeriodPt(period) {
  return PERIOD_LABELS_PT[period] || period;
}

export function formatScheduleSlotPt(isoString) {
  if (!isoString) return "";
  const { dateIso, time } = extractDateAndTimeInZone(isoString, APP_TIME_ZONE);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso);
  if (!match) return dateIso;
  const day = match[3];
  const month = SHORT_MONTH_LABELS_PT[Number(match[2]) - 1] || match[2];
  return time ? `${day} ${month} · ${time}` : `${day} ${month}`;
}

export function formatRateDisplay(rate) {
  return typeof rate === "number" ? `${rate}%` : "—";
}

const BRL_FORMATTER = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export function formatCurrencyCentsPt(cents) {
  const value = Number(cents ?? 0) / 100;
  return BRL_FORMATTER.format(Number.isFinite(value) ? value : 0);
}

export function fetchLeadershipReport({
  departmentId = "",
  period = "cycle",
  historyMonths = 6,
} = {}) {
  const params = new URLSearchParams();
  if (departmentId) params.set("departmentId", departmentId);
  if (period) params.set("period", period);
  if (historyMonths) params.set("historyMonths", String(historyMonths));
  const query = params.toString();
  return apiRequest(`/reports${query ? `?${query}` : ""}`);
}

export function fetchWhatsAppReport({
  yearMonth = "",
  historyMonths = 6,
} = {}) {
  const params = new URLSearchParams();
  if (yearMonth) params.set("yearMonth", yearMonth);
  if (historyMonths) params.set("historyMonths", String(historyMonths));
  const query = params.toString();
  return apiRequest(`/whatsapp/report${query ? `?${query}` : ""}`);
}
