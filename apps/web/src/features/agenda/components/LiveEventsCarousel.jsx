"use client";

import { useEffect, useRef, useState } from "react";
import { ClockIcon, EyeIcon, MapPinIcon } from "@/components/ui/icons";
import { StaffingChip } from "./StaffingChip";
import styles from "./LiveEventsCarousel.module.css";

const AUTO_ADVANCE_MS = 6000;
const AUTO_SLIDE_DURATION_MS = 1100;
const MANUAL_SLIDE_DURATION_MS = 520;
const MANUAL_PAUSE_MS = 2 * 60 * 1000;
const CLOCK_TICK_MS = 1000;
const DRAG_THRESHOLD_PX = 6;

const timestamp = () => Date.now();

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const easeInOutSine = (progress) => -(Math.cos(Math.PI * progress) - 1) / 2;

function animateScroll(track, left, duration) {
  if (prefersReducedMotion() || duration <= 0) {
    track.scrollLeft = left;
    return () => {};
  }
  const from = track.scrollLeft;
  const distance = left - from;
  let frame = 0;
  let startedAt = null;
  track.dataset.animating = "true";
  const finish = () => {
    window.cancelAnimationFrame(frame);
    delete track.dataset.animating;
  };
  const step = (now) => {
    startedAt ??= now;
    const progress = Math.min(1, (now - startedAt) / duration);
    track.scrollLeft = from + distance * easeInOutSine(progress);
    if (progress < 1) frame = window.requestAnimationFrame(step);
    else finish();
  };
  frame = window.requestAnimationFrame(step);
  return finish;
}

function LiveEventSlide({ event, position, total, onOpenDetail }) {
  const isControlledLive = Boolean(
    event.liturgyLive || event.isStandaloneLiturgy,
  );
  return (
    <article
      className={styles.slide}
      role="group"
      aria-roledescription="slide"
      aria-label={`${position} de ${total}: ${event.name}`}
    >
      <div className={styles.datePanel}>
        <span
          className={styles.liveLabel}
          data-live={isControlledLive || undefined}
        >
          {isControlledLive && (
            <span className={styles.liveDot} aria-hidden="true" />
          )}
          {isControlledLive ? "Ao vivo" : "Agora"}
        </span>
        <span className={styles.day}>{event.day}</span>
        <span className={styles.month}>{event.monthShort}</span>
        <span className={styles.weekday}>{event.weekdayFull}</span>
      </div>

      <div className={styles.body}>
        <h2 className={styles.title}>{event.name}</h2>

        <div className={styles.facts}>
          <span className={styles.fact}>
            <ClockIcon />
            {event.timesLabel}
          </span>
          {event.location && (
            <span className={styles.fact}>
              <MapPinIcon />
              {event.location}
            </span>
          )}
        </div>

        {event.description && (
          <p className={styles.description}>{event.description}</p>
        )}

        {event.departments.length > 0 && (
          <ul
            className={styles.ministries}
            aria-label={`Ministérios de ${event.name}`}
          >
            {event.departments.map((department) => (
              <li key={department.id}>
                {department.staffing ? (
                  <StaffingChip status={department.staffing.status}>
                    {department.name}
                  </StaffingChip>
                ) : (
                  <span className={styles.ministryChip}>{department.name}</span>
                )}
              </li>
            ))}
          </ul>
        )}

        {!event.isStandaloneLiturgy && (
          <div className={styles.footer}>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.detailsButton}
                onClick={() => onOpenDetail(event)}
              >
                <EyeIcon />
                <span>Ver detalhes</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

export function LiveEventsCarousel({ events, onOpenDetail }) {
  const trackRef = useRef(null);
  const dragRef = useRef(null);
  const suppressClickRef = useRef(false);
  const lastAdvanceAtRef = useRef(0);
  const pausedUntilRef = useRef(0);
  const isHoveredRef = useRef(false);
  const stopAnimationRef = useRef(() => {});
  const [activeIndex, setActiveIndex] = useState(0);
  const total = events.length;
  const isCarousel = total > 1;
  const currentIndex = Math.min(activeIndex, total - 1);

  const indexFromScroll = () => {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return 0;
    return Math.round(track.scrollLeft / track.clientWidth);
  };

  const scrollToIndex = (index) => {
    const track = trackRef.current;
    if (!track) return;
    stopAnimationRef.current();
    stopAnimationRef.current = animateScroll(
      track,
      index * track.clientWidth,
      MANUAL_SLIDE_DURATION_MS,
    );
  };

  const pauseAfterManualMove = () => {
    const now = timestamp();
    pausedUntilRef.current = now + MANUAL_PAUSE_MS;
    lastAdvanceAtRef.current = now;
  };

  useEffect(() => {
    if (!isCarousel) return undefined;
    lastAdvanceAtRef.current = timestamp();
    const timer = window.setInterval(() => {
      const now = timestamp();
      const isWaiting =
        now < pausedUntilRef.current ||
        now - lastAdvanceAtRef.current < AUTO_ADVANCE_MS;
      if (isWaiting || isHoveredRef.current || dragRef.current) return;
      lastAdvanceAtRef.current = now;
      const track = trackRef.current;
      if (!track || track.clientWidth === 0) return;
      const next =
        (Math.round(track.scrollLeft / track.clientWidth) + 1) % total;
      stopAnimationRef.current();
      stopAnimationRef.current = animateScroll(
        track,
        next * track.clientWidth,
        AUTO_SLIDE_DURATION_MS,
      );
    }, CLOCK_TICK_MS);
    return () => {
      window.clearInterval(timer);
      stopAnimationRef.current();
    };
  }, [isCarousel, total]);

  const handleScroll = () => setActiveIndex(indexFromScroll());

  const handlePointerDown = (pointerEvent) => {
    if (!isCarousel) return;
    pauseAfterManualMove();
    stopAnimationRef.current();
    if (pointerEvent.pointerType !== "mouse" || pointerEvent.button !== 0) {
      return;
    }
    const track = trackRef.current;
    dragRef.current = {
      pointerId: pointerEvent.pointerId,
      startX: pointerEvent.clientX,
      startScroll: track.scrollLeft,
      moved: false,
    };
  };

  const handlePointerMove = (pointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== pointerEvent.pointerId) return;
    const deltaX = pointerEvent.clientX - drag.startX;
    if (!drag.moved && Math.abs(deltaX) < DRAG_THRESHOLD_PX) return;
    if (!drag.moved) {
      drag.moved = true;
      trackRef.current.setPointerCapture(pointerEvent.pointerId);
      trackRef.current.dataset.dragging = "true";
    }
    trackRef.current.scrollLeft = drag.startScroll - deltaX;
  };

  const finishDrag = (pointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== pointerEvent.pointerId) return;
    dragRef.current = null;
    if (!drag.moved) return;
    const track = trackRef.current;
    delete track.dataset.dragging;
    suppressClickRef.current = true;
    pauseAfterManualMove();
    const deltaX = pointerEvent.clientX - drag.startX;
    const startIndex = Math.round(drag.startScroll / track.clientWidth);
    const swipedIndex =
      Math.abs(deltaX) > track.clientWidth * 0.15
        ? startIndex + (deltaX < 0 ? 1 : -1)
        : startIndex;
    scrollToIndex(Math.max(0, Math.min(total - 1, swipedIndex)));
  };

  const handleWheel = () => {
    pauseAfterManualMove();
    stopAnimationRef.current();
  };

  const handleClickCapture = (clickEvent) => {
    if (!suppressClickRef.current) return;
    suppressClickRef.current = false;
    clickEvent.preventDefault();
    clickEvent.stopPropagation();
  };

  const goTo = (index) => {
    pauseAfterManualMove();
    scrollToIndex(index);
  };

  return (
    <section
      className={styles.carousel}
      aria-roledescription={isCarousel ? "carrossel" : undefined}
      aria-label="Acontecendo agora"
      onPointerEnter={() => {
        isHoveredRef.current = true;
      }}
      onPointerLeave={() => {
        isHoveredRef.current = false;
      }}
      onFocus={() => {
        isHoveredRef.current = true;
      }}
      onBlur={(blurEvent) => {
        if (!blurEvent.currentTarget.contains(blurEvent.relatedTarget)) {
          isHoveredRef.current = false;
        }
      }}
    >
      <div
        ref={trackRef}
        className={styles.track}
        data-carousel={isCarousel ? "true" : undefined}
        onScroll={isCarousel ? handleScroll : undefined}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onWheel={isCarousel ? handleWheel : undefined}
        onClickCapture={handleClickCapture}
      >
        {events.map((event, index) => (
          <LiveEventSlide
            key={event.id}
            event={event}
            position={index + 1}
            total={total}
            onOpenDetail={onOpenDetail}
          />
        ))}
      </div>

      {isCarousel && (
        <div className={styles.dots}>
          {events.map((event, index) => (
            <button
              key={event.id}
              type="button"
              aria-label={`Mostrar ${event.name} (${index + 1} de ${total})`}
              aria-current={index === currentIndex ? "true" : undefined}
              className={styles.dot}
              onClick={() => goTo(index)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
