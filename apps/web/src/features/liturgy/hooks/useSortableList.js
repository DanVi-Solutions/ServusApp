"use client";

import { useEffect, useRef, useState } from "react";

const DEFAULT_GAP = 8;
const HOLD_TO_DRAG_MS = 450;
const HOLD_MOVE_TOLERANCE_PX = 10;
const MOUSE_DRAG_THRESHOLD_PX = 5;
const HOLD_VIBRATION_MS = 35;
const CLICK_SUPPRESSION_MS = 400;
const IGNORED_TARGETS = "[data-sortable-ignore]";

function moveItem(ids, fromIndex, toIndex) {
  const next = [...ids];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

function measureRows(listElement) {
  const nodes = [...listElement.querySelectorAll("[data-sortable-id]")];
  const rects = nodes.map((node) => node.getBoundingClientRect());
  const gap =
    rects.length > 1
      ? Math.max(0, rects[1].top - rects[0].bottom)
      : DEFAULT_GAP;
  return { rects, gap };
}

function overIndexOf({ rects, fromIndex, deltaY, lockedCount }) {
  const dragged = rects[fromIndex];
  const center = dragged.top + dragged.height / 2 + deltaY;
  const overIndex = rects.filter(
    (rect, index) => index !== fromIndex && rect.top + rect.height / 2 < center,
  ).length;
  return Math.max(lockedCount, overIndex);
}

function releaseSession(session) {
  window.clearTimeout(session.timerId);
  session.detach();
  document.body.style.userSelect = session.previousUserSelect;
}

export function useSortableList(
  items,
  { onReorder, disabled = false, lockedCount = 0 },
) {
  const listRef = useRef(null);
  const sessionRef = useRef(null);
  const suppressClicksUntilRef = useRef(0);
  const [drag, setDrag] = useState(null);
  const [holdingId, setHoldingId] = useState(null);
  const ids = items.map((item) => item.id);

  useEffect(() => {
    const sessions = sessionRef;
    return () => {
      if (sessions.current) releaseSession(sessions.current);
    };
  }, []);

  const commit = (fromIndex, toIndex) => {
    if (fromIndex === toIndex || toIndex >= ids.length) return;
    if (fromIndex < lockedCount || toIndex < lockedCount) return;
    onReorder?.(moveItem(ids, fromIndex, toIndex));
  };

  const finish = (shouldCommit) => {
    const session = sessionRef.current;
    if (!session) return;
    sessionRef.current = null;
    releaseSession(session);
    setHoldingId(null);
    setDrag(null);
    if (!session.active) return;
    suppressClicksUntilRef.current = performance.now() + CLICK_SUPPRESSION_MS;
    if (shouldCommit) {
      commit(session.fromIndex, overIndexOf(session));
    }
  };

  const activate = (session) => {
    if (sessionRef.current !== session || !listRef.current) return;
    const { rects, gap } = measureRows(listRef.current);
    Object.assign(session, {
      active: true,
      rects,
      gap,
      originY: session.lastY,
      deltaY: 0,
    });
    document.body.style.userSelect = "none";
    if (session.isTouch) navigator.vibrate?.(HOLD_VIBRATION_MS);
    setHoldingId(null);
    setDrag({
      id: session.id,
      fromIndex: session.fromIndex,
      overIndex: session.fromIndex,
      deltaY: 0,
      rects,
      gap,
    });
  };

  const follow = (session, clientY) => {
    session.deltaY = clientY - session.originY;
    const overIndex = overIndexOf(session);
    setDrag((prev) =>
      prev ? { ...prev, deltaY: session.deltaY, overIndex } : prev,
    );
  };

  const begin = ({ id, clientX, clientY, isTouch }) => {
    const fromIndex = ids.indexOf(id);
    if (fromIndex < lockedCount) return null;
    finish(false);
    const session = {
      id,
      fromIndex,
      lockedCount,
      isTouch,
      active: false,
      startX: clientX,
      startY: clientY,
      lastY: clientY,
      originY: clientY,
      deltaY: 0,
      rects: [],
      gap: DEFAULT_GAP,
      timerId: null,
      previousUserSelect: document.body.style.userSelect,
      detach: () => {},
    };
    sessionRef.current = session;
    return session;
  };

  const movedBeyond = (session, clientX, clientY, tolerance) =>
    Math.max(
      Math.abs(clientX - session.startX),
      Math.abs(clientY - session.startY),
    ) > tolerance;

  const startTouch = (event, id) => {
    if (disabled || event.touches.length !== 1) return;
    if (event.target.closest(IGNORED_TARGETS)) return;
    const touch = event.touches[0];
    const session = begin({
      id,
      clientX: touch.clientX,
      clientY: touch.clientY,
      isTouch: true,
    });
    if (!session) return;

    const handleMove = (moveEvent) => {
      const point = moveEvent.touches[0];
      if (!point) return;
      session.lastY = point.clientY;
      if (!session.active) {
        if (
          movedBeyond(
            session,
            point.clientX,
            point.clientY,
            HOLD_MOVE_TOLERANCE_PX,
          )
        ) {
          finish(false);
        }
        return;
      }
      if (moveEvent.cancelable) moveEvent.preventDefault();
      follow(session, point.clientY);
    };
    const handleEnd = () => finish(true);
    const handleCancel = () => finish(false);

    window.addEventListener("touchmove", handleMove, { passive: false });
    window.addEventListener("touchend", handleEnd);
    window.addEventListener("touchcancel", handleCancel);
    session.detach = () => {
      window.removeEventListener("touchmove", handleMove);
      window.removeEventListener("touchend", handleEnd);
      window.removeEventListener("touchcancel", handleCancel);
    };
    setHoldingId(id);
    session.timerId = window.setTimeout(
      () => activate(session),
      HOLD_TO_DRAG_MS,
    );
  };

  const startPointer = (event, id) => {
    if (disabled || event.pointerType === "touch" || event.button > 0) return;
    if (event.target.closest(IGNORED_TARGETS)) return;
    const session = begin({
      id,
      clientX: event.clientX,
      clientY: event.clientY,
      isTouch: false,
    });
    if (!session) return;

    const handleMove = (moveEvent) => {
      if (!session.active) {
        if (
          !movedBeyond(
            session,
            moveEvent.clientX,
            moveEvent.clientY,
            MOUSE_DRAG_THRESHOLD_PX,
          )
        ) {
          return;
        }
        activate(session);
      }
      follow(session, moveEvent.clientY);
    };
    const handleUp = () => finish(true);
    const handleCancel = () => finish(false);

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleCancel);
    session.detach = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleCancel);
    };
  };

  const getItemStyle = (index) => {
    if (!drag) return undefined;
    if (index === drag.fromIndex) {
      return {
        transform: `translateY(${drag.deltaY}px)`,
        zIndex: 2,
        position: "relative",
      };
    }
    const shift = drag.rects[drag.fromIndex].height + drag.gap;
    if (index > drag.fromIndex && index <= drag.overIndex) {
      return {
        transform: `translateY(${-shift}px)`,
        transition: "transform 160ms ease",
      };
    }
    if (index < drag.fromIndex && index >= drag.overIndex) {
      return {
        transform: `translateY(${shift}px)`,
        transition: "transform 160ms ease",
      };
    }
    return { transition: "transform 160ms ease" };
  };

  const getItemProps = (id) => ({
    onTouchStart: (event) => startTouch(event, id),
    onPointerDown: (event) => startPointer(event, id),
    onContextMenu: (event) => {
      if (!disabled) event.preventDefault();
    },
  });

  const getKeyboardHandleProps = (id, label) => ({
    type: "button",
    "aria-label": label,
    "aria-roledescription": "alça de arrastar",
    disabled: disabled || ids.indexOf(id) < lockedCount,
    onKeyDown: (event) => {
      const index = ids.indexOf(id);
      if (event.key === "ArrowUp") {
        event.preventDefault();
        commit(index, index - 1);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        commit(index, index + 1);
      }
    },
  });

  const isClickSuppressed = () =>
    performance.now() < suppressClicksUntilRef.current;

  return {
    listRef,
    draggingId: drag?.id ?? null,
    holdingId,
    getItemStyle,
    getItemProps,
    getKeyboardHandleProps,
    isClickSuppressed,
  };
}
