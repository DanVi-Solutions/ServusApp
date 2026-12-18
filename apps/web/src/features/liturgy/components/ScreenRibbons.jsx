"use client";

import { useEffect, useRef } from "react";
import { createRibbonAnimation } from "@/components/ribbons/ribbonAnimation";
import { whenSplashDone } from "@/lib/brandSplash";

const DISSOLVE_SECONDS = 1.4;

export function ScreenRibbons({ active, className }) {
  const canvasRef = useRef(null);
  const animationRef = useRef(null);
  const activeRef = useRef(active);

  useEffect(() => {
    const canvas = canvasRef.current;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const animation = createRibbonAnimation(canvas, {
      count: 2,
      stillCount: 2,
      opacity: 0.8,
      thicknessScale: 0.85,
      exit: "trail",
      respawnDelay: [4, 9],
    });
    const listeners = new AbortController();
    const { signal } = listeners;
    let isStarted = false;

    const start = () => {
      if (signal.aborted) return;
      isStarted = true;
      animationRef.current = animation;
      animation.start({
        still: reducedMotion.matches,
        dissolved: !activeRef.current,
      });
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
      animationRef.current = null;
    };
  }, []);

  useEffect(() => {
    activeRef.current = active;
    const animation = animationRef.current;
    if (!animation) return;
    if (active) animation.restore();
    else animation.dissolve(DISSOLVE_SECONDS);
  }, [active]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
