"use client";

import { useEffect } from "react";

const HIDE_AFTER_IDLE_MS = 900;
const ACTIVITY = Object.freeze({ SCROLLING: "scrolling", IDLE: "idle" });

const scrollerOf = (target) =>
  target === document ? document.documentElement : target;

export function AutoHideScrollbar() {
  useEffect(() => {
    const idleTimers = new Map();

    const markIdle = (scroller) => {
      idleTimers.delete(scroller);
      scroller.dataset.scrollActivity = ACTIVITY.IDLE;
    };

    const handleScroll = ({ target }) => {
      const scroller = scrollerOf(target);
      if (!(scroller instanceof HTMLElement)) return;

      window.clearTimeout(idleTimers.get(scroller));
      if (scroller.dataset.scrollActivity !== ACTIVITY.SCROLLING) {
        scroller.dataset.scrollActivity = ACTIVITY.SCROLLING;
      }
      idleTimers.set(
        scroller,
        window.setTimeout(markIdle, HIDE_AFTER_IDLE_MS, scroller),
      );
    };

    const options = { capture: true, passive: true };
    document.addEventListener("scroll", handleScroll, options);
    return () => {
      document.removeEventListener("scroll", handleScroll, options);
      idleTimers.forEach((timer, scroller) => {
        window.clearTimeout(timer);
        delete scroller.dataset.scrollActivity;
      });
    };
  }, []);

  return null;
}
