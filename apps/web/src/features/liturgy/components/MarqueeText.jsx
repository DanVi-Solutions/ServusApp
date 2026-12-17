"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./MarqueeText.module.css";

const PIXELS_PER_SECOND = 22;
const MIN_TRAVEL_SECONDS = 2;
const TRAVEL_SHARE = 0.35;
const OVERFLOW_TOLERANCE_PX = 1;

export function MarqueeText({ children, className = "" }) {
  const viewportRef = useRef(null);
  const contentRef = useRef(null);
  const [overflowPx, setOverflowPx] = useState(0);

  useEffect(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!viewport || !content) return undefined;

    const observer = new ResizeObserver(() => {
      const hidden = content.offsetWidth - viewport.clientWidth;
      setOverflowPx(hidden > OVERFLOW_TOLERANCE_PX ? hidden : 0);
    });
    observer.observe(viewport);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  const travelSeconds = Math.max(
    MIN_TRAVEL_SECONDS,
    overflowPx / PIXELS_PER_SECOND,
  );

  return (
    <span
      ref={viewportRef}
      className={`${styles.viewport} ${className}`}
      data-overflowing={overflowPx > 0 || undefined}
      title={overflowPx > 0 ? children : undefined}
      style={
        overflowPx > 0
          ? {
              "--marquee-shift": `${-overflowPx}px`,
              "--marquee-duration": `${travelSeconds / TRAVEL_SHARE}s`,
            }
          : undefined
      }
    >
      <span ref={contentRef} className={styles.content}>
        {children}
      </span>
    </span>
  );
}
