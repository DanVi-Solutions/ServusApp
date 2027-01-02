"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const MIN_PRESS_MS = 140;

export function useTactilePress() {
  const [pressedKey, setPressedKey] = useState(null);
  const timeoutRef = useRef(null);
  const pointerDownKeyRef = useRef(null);

  const clearTimer = useCallback(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const triggerPress = useCallback(
    (key) => {
      clearTimer();
      setPressedKey(key);
      timeoutRef.current = window.setTimeout(() => {
        timeoutRef.current = null;
        setPressedKey(null);
      }, MIN_PRESS_MS);
    },
    [clearTimer],
  );

  const startPress = useCallback(
    (key, event) => {
      if (event?.pointerType === "mouse" && event.button !== 0) return;
      pointerDownKeyRef.current = key;
      triggerPress(key);
    },
    [triggerPress],
  );

  const pressProps = useCallback(
    (key, { disabled = false, onPointerDown, onClick } = {}) => ({
      "data-pressed": pressedKey === key || undefined,
      onPointerDown: (event) => {
        if (!disabled) startPress(key, event);
        onPointerDown?.(event);
      },
      onClick: (event) => {
        const hadPointerDown = pointerDownKeyRef.current === key;
        pointerDownKeyRef.current = null;
        if (!disabled && !hadPointerDown) triggerPress(key);
        onClick?.(event);
      },
    }),
    [pressedKey, startPress, triggerPress],
  );

  return { pressedKey, startPress, pulsePress: triggerPress, pressProps };
}
