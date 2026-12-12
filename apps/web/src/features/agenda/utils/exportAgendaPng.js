import {
  lastDayOfMonthIso,
  monthLabelOf,
} from "@/features/agenda/utils/agendaDates";
import { PILL, exportBrandedPng } from "@/features/exports/brandedDocument";
import { formatExportPeriod } from "@/features/schedules/utils/exportSchedulePng";
import {
  WEEKDAY_FULL_PT,
  compareScheduleEvents,
  formatMultiDayRangeDisplay,
  getWeekdayIndex,
  parseIsoDateParts,
} from "@/features/schedules/utils/scheduleDates";
import { SITE_URL } from "@/lib/siteUrl";

const PUBLIC_AGENDA_URL = `${SITE_URL}agenda-anual`;

export const EXPORT_MODE = Object.freeze({ MONTH: "month", WEEK: "week" });

export function buildAgendaExportPayload({
  events,
  mode,
  monthKey,
  weekStart,
  weekEnd,
  includeMinistries = true,
}) {
  const from = mode === EXPORT_MODE.WEEK ? weekStart : `${monthKey}-01`;
  const until =
    mode === EXPORT_MODE.WEEK ? weekEnd : lastDayOfMonthIso(monthKey);
  const inRange = events
    .filter((event) => {
      if (!event.published) return false;
      const endIso = event.endDateIso || event.dateIso;
      return event.dateIso <= until && endIso >= from;
    })
    .sort((a, b) =>
      compareScheduleEvents(
        { dateIso: a.dateIso, time: a.startTime || a.times?.[0] },
        { dateIso: b.dateIso, time: b.startTime || b.times?.[0] },
      ),
    );

  const days = new Map();
  for (const event of inRange) {
    const displayDate = event.dateIso < from ? from : event.dateIso;
    const isMultiDay = Boolean(event.isMultiDay);
    const dayKey = isMultiDay
      ? `${event.dateIso}..${event.endDateIso}`
      : displayDate;

    if (!days.has(dayKey)) {
      const rangeDisplay = isMultiDay
        ? formatMultiDayRangeDisplay(event.dateIso, event.endDateIso)
        : null;
      days.set(dayKey, {
        dateIso: isMultiDay ? event.dateIso : displayDate,
        ...(isMultiDay && {
          dayLabel: event.dayLabel || rangeDisplay.dayLabel,
          monthLabel: event.monthShort || rangeDisplay.monthShort,
        }),
        weekdayLabel: isMultiDay
          ? event.weekdayRangeLabel || rangeDisplay.weekdayLabel
          : WEEKDAY_FULL_PT[getWeekdayIndex(displayDate)] || "",
        items: [],
      });
    }

    days.get(dayKey).items.push({
      id: event.id,
      time: event.timesLabel || event.startTime || event.times?.[0] || "",
      name: event.name,
      location: event.location || "",
      ministries: includeMinistries
        ? event.departments.map((department) => department.name)
        : [],
    });
  }

  return {
    mode,
    from,
    until,
    periodLabel:
      mode === EXPORT_MODE.WEEK
        ? `Semana de ${formatExportPeriod(parseIsoDateParts(weekStart), parseIsoDateParts(weekEnd))}`
        : monthLabelOf(monthKey),
    days: [...days.values()],
    total: inRange.length,
    includeMinistries,
  };
}

function toDocument(payload) {
  return {
    header: {
      eyebrow: "EVENTOS DA IGREJA",
      title: "Agenda Anual",
      period: payload.periodLabel,
      note: "",
      chips: [
        {
          text: payload.total === 1 ? "1 evento" : `${payload.total} eventos`,
        },
      ],
    },
    legend: [],
    days: payload.days.map((day) => ({
      dateIso: day.dateIso,
      dayLabel: day.dayLabel,
      monthLabel: day.monthLabel,
      weekdayLabel: day.weekdayLabel,
      items: day.items.map((item) => ({
        lead: { value: item.time },
        title: item.name,
        subtitle: item.location,
        isOpen: false,
        pills: item.ministries.map((text) => ({ text, tone: PILL.SOLID })),
      })),
    })),
    footer: {
      url: PUBLIC_AGENDA_URL,
      eyebrow: "AGENDA ANUAL",
      heading: "Acompanhe a agenda da igreja",
      description:
        "Escaneie o QR Code ao lado ou acesse o link abaixo para ver todos os eventos do ano.",
    },
  };
}

export function exportAgendaPng(payload) {
  const fileName = `agenda-anual-${payload.from}-a-${payload.until}.png`;
  return exportBrandedPng(toDocument(payload), fileName);
}
