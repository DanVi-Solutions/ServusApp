"use client";

import { useEffect, useRef } from "react";
import { createRibbonAnimation } from "@/components/ribbons/ribbonAnimation";
import { whenSplashDone } from "@/lib/brandSplash";
import styles from "./LoginVisualPanel.module.css";

export function LoginRibbons() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const animation = createRibbonAnimation(canvas);
    const listeners = new AbortController();
    const { signal } = listeners;
    let isStarted = false;

    const start = () => {
      if (signal.aborted) return;
      isStarted = true;
      animation.start({ still: reducedMotion.matches });
    };

    const resizeObserver = new ResizeObserver(() => {
      if (isStarted && animation.wasResized()) start();
    });

    whenSplashDone().then(start);
    resizeObserver.observe(canvas);
    reducedMotion.addEventListener("change", start, { signal });
    document.addEventListener(
      "visibilitychange",
      () => {
        if (!isStarted || reducedMotion.matches) return;
        if (document.hidden) animation.pause();
        else animation.resume();
      },
      { signal },
    );

    return () => {
      listeners.abort();
      resizeObserver.disconnect();
      animation.pause();
    };
  }, []);

  return <canvas ref={canvasRef} className={styles.ribbons} />;
}
