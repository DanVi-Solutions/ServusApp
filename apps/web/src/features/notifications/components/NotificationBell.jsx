"use client";

import { useId, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangleIcon,
  BellIcon,
  CalendarConflictIcon,
  CalendarDaysIcon,
  ChevronRightIcon,
  CloseIcon,
  SwapIcon,
} from "@/components/ui/icons";
import {
  APP_TIME_ZONE,
  extractDateAndTimeInZone,
  formatScheduleDateDisplay,
} from "@/features/schedules/utils/scheduleDates";
import styles from "./NotificationBell.module.css";

const relativeTime = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });

const TIME_STEPS = [
  { unit: "minute", seconds: 60, limit: 60 },
  { unit: "hour", seconds: 3600, limit: 24 },
  { unit: "day", seconds: 86400, limit: 7 },
  { unit: "week", seconds: 604800, limit: Infinity },
];

function formatWhen(isoDate) {
  const elapsedSeconds = (Date.now() - new Date(isoDate).getTime()) / 1000;
  if (elapsedSeconds < 60) return "agora";
  const step = TIME_STEPS.find(
    ({ seconds, limit }) => elapsedSeconds / seconds < limit,
  );
  return relativeTime.format(
    -Math.floor(elapsedSeconds / step.seconds),
    step.unit,
  );
}

function describeSchedule({ name, scheduleAt, department }) {
  const { dateIso, time } = extractDateAndTimeInZone(scheduleAt, APP_TIME_ZONE);
  const { day, monthShort, weekdayFull } = formatScheduleDateDisplay(dateIso);
  return {
    when: `${weekdayFull}, ${day} ${monthShort} às ${time}`,
    label: `${name} (${department.name})`,
  };
}

const plural = (count, singular, pluralForm) =>
  count === 1 ? singular : pluralForm;

const URGENT_COPY = {
  AGENDA_SCHEDULE_CONFLICTS: {
    Icon: CalendarConflictIcon,
    title: (item) =>
      item.count === 1
        ? "Há 1 conflito entre escalas"
        : `Há ${item.count} conflitos entre escalas`,
    description: "Ação necessária: revise na aba Escalas.",
  },
  DECLINED_ASSIGNMENTS: {
    Icon: SwapIcon,
    title: (item) =>
      item.count === 1
        ? "1 pessoa aguarda substituição"
        : `${item.count} pessoas aguardam substituição`,
    description: "Escolha outro voluntário em Escalas.",
  },
  CHANGE_REQUESTS_RECEIVED: {
    Icon: SwapIcon,
    title: (item) =>
      `Você foi indicado para ${item.count} ${plural(item.count, "substituição", "substituições")}`,
    description: "Responda se pode assumir o lugar.",
  },
  CHANGE_REQUESTS_REJECTED: {
    Icon: AlertTriangleIcon,
    title: (item) =>
      item.count === 1
        ? "1 pedido de substituição foi recusado"
        : `${item.count} pedidos de substituição foram recusados`,
    description: "Indique outra pessoa ou confirme presença em Escalas.",
  },
  PENDING_CONFIRMATIONS: {
    Icon: AlertTriangleIcon,
    title: (item) =>
      `${item.count} ${plural(item.count, "escala aguardando", "escalas aguardando")} sua confirmação`,
    description: "Confirme presença ou avise que não pode.",
  },
  AGENDA_NEXT_YEAR_PLANNING: {
    Icon: CalendarDaysIcon,
    title: (item) =>
      item.year
        ? `Agenda Anual de ${item.year} liberada`
        : "Próximo ciclo da Agenda Anual liberado",
    description: "Os novos meses já estão liberados para planejar o ano.",
  },
};

function bellLabel(unreadCount, urgentCount) {
  const parts = [];
  if (urgentCount > 0) {
    parts.push(
      `${urgentCount} ${plural(urgentCount, "urgência", "urgências")}`,
    );
  }
  if (unreadCount > 0) {
    parts.push(`${unreadCount} não ${plural(unreadCount, "lida", "lidas")}`);
  }
  return parts.length ? `Notificações (${parts.join(", ")})` : "Notificações";
}

function badgeLabel(count) {
  return count > 9 ? "9+" : String(count);
}

export function NotificationBell({ center }) {
  const router = useRouter();
  const popoverId = useId();
  const popoverRef = useRef(null);
  const { items, unreadCount, hasMore, status } = center;
  const urgent = (center.urgent ?? []).filter(
    (item) => URGENT_COPY[item.type] && item.count > 0,
  );
  const urgentCount = urgent.reduce((total, item) => total + item.count, 0);
  const badgeCount = unreadCount + urgentCount;

  const handleOpenUrgent = (item) => {
    popoverRef.current?.hidePopover?.();
    if (item.link) router.push(item.link);
    window.dispatchEvent(
      new CustomEvent("servus:urgent-action", { detail: item }),
    );
  };

  const handleOpen = (notification) => {
    center.markRead(notification.id);
    popoverRef.current?.hidePopover?.();
    if (notification.link) router.push(notification.link);
    if (notification.type === "AGENDA_SCHEDULE_CONFLICT") {
      window.dispatchEvent(
        new CustomEvent("servus:urgent-action", {
          detail: { type: "AGENDA_SCHEDULE_CONFLICTS" },
        }),
      );
    }
  };

  return (
    <>
      <button
        type="button"
        popoverTarget={popoverId}
        aria-label={bellLabel(unreadCount, urgentCount)}
        className={styles.bellButton}
      >
        <BellIcon />
        {badgeCount > 0 && (
          <span
            className={`${styles.bellBadge} ${
              urgentCount > 0 ? styles.bellBadgeUrgent : ""
            }`}
            aria-hidden="true"
          >
            {badgeLabel(badgeCount)}
          </span>
        )}
      </button>

      <div
        ref={popoverRef}
        id={popoverId}
        popover="auto"
        className={styles.popoverPanel}
      >
        <div className={styles.popoverHeader}>
          <span className={styles.popoverTitle}>Notificações</span>
          {unreadCount > 0 && (
            <button
              type="button"
              className={styles.popoverTextAction}
              onClick={center.markAllRead}
            >
              Marcar como lidas
            </button>
          )}
        </div>

        {urgent.length > 0 && (
          <section className={styles.urgentSection} aria-label="Urgente">
            <span className={styles.urgentHeading}>Urgente</span>
            <ul className={styles.urgentList}>
              {urgent.map((item) => {
                const { Icon, title, description } = URGENT_COPY[item.type];
                return (
                  <li key={item.type}>
                    <button
                      type="button"
                      className={styles.urgentItem}
                      onClick={() => handleOpenUrgent(item)}
                    >
                      <span className={styles.urgentIcon} aria-hidden="true">
                        <Icon />
                      </span>
                      <span className={styles.urgentText}>
                        <span className={styles.urgentTitle}>
                          {title(item)}
                        </span>
                        <span className={styles.urgentDesc}>{description}</span>
                      </span>
                      <ChevronRightIcon className={styles.urgentChevron} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {status === "loading" && items.length === 0 ? (
          <p className={styles.emptyState} role="status">
            Carregando notificações...
          </p>
        ) : status === "error" && items.length === 0 ? (
          <div className={styles.emptyState}>
            <p>Não foi possível carregar as notificações.</p>
            <button
              type="button"
              className={styles.popoverTextAction}
              onClick={center.refresh}
            >
              Tentar novamente
            </button>
          </div>
        ) : items.length === 0 ? (
          <p className={styles.emptyState}>Nenhuma notificação por aqui.</p>
        ) : (
          <ul className={styles.notificationList}>
            {items.map((notification) => (
              <li
                key={notification.id}
                className={`${styles.notificationItem} ${
                  notification.readAt ? "" : styles.notificationUnread
                }`}
              >
                <button
                  type="button"
                  className={styles.notificationOpen}
                  onClick={() => handleOpen(notification)}
                >
                  <span className={styles.notificationTitle}>
                    {!notification.readAt && (
                      <span className={styles.unreadDot} aria-hidden="true" />
                    )}
                    {notification.title}
                    {!notification.readAt && (
                      <span className="visually-hidden"> (não lida)</span>
                    )}
                  </span>
                  {notification.schedules?.length > 1 && (
                    <span className={styles.scheduleGroup}>
                      {notification.schedules.map((schedule) => {
                        const { when, label } = describeSchedule(schedule);
                        return (
                          <span
                            key={schedule.id}
                            className={styles.scheduleGroupItem}
                          >
                            <span className={styles.scheduleGroupName}>
                              {label}
                            </span>
                            <span>{when}</span>
                          </span>
                        );
                      })}
                    </span>
                  )}
                  <span className={styles.notificationDesc}>
                    {notification.body}
                  </span>
                  <time
                    dateTime={notification.createdAt}
                    className={styles.notificationTime}
                  >
                    {formatWhen(notification.createdAt)}
                  </time>
                </button>
                <button
                  type="button"
                  aria-label={`Apagar notificação: ${notification.title}`}
                  className={styles.dismissButton}
                  onClick={() => center.remove(notification.id)}
                >
                  <CloseIcon />
                </button>
              </li>
            ))}
          </ul>
        )}

        {(hasMore || items.length > 0) && (
          <div className={styles.popoverFooter}>
            {hasMore ? (
              <button
                type="button"
                className={styles.popoverTextAction}
                onClick={center.loadMore}
              >
                Carregar mais
              </button>
            ) : (
              <span />
            )}
            {items.length > 0 && (
              <button
                type="button"
                className={styles.popoverTextAction}
                onClick={center.clearAll}
              >
                Limpar todas
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
