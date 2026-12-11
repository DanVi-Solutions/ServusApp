import { closeAnimatedRightDrawer } from "./rightDrawer";
import styles from "./saveCelebration.module.css";

const DOTS_MERGE_MS = 260;
const DROP_TRAVEL_MS = 540;
const HOLD_MS = 620;
const EXIT_MS = 260;
const BUTTON_RESET_DELAY_MS = 480;

const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const supportsPopover = () =>
  typeof HTMLElement !== "undefined" &&
  typeof HTMLElement.prototype.showPopover === "function";

const centerOf = (rect) => ({
  x: rect.left + rect.width / 2,
  y: rect.top + rect.height / 2,
});

function createPart(tagName, className) {
  const element = document.createElement(tagName);
  element.className = className;
  return element;
}

function createCheckMark() {
  const svgNamespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNamespace, "svg");
  svg.setAttribute("viewBox", "0 0 48 48");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", styles.check);
  const path = document.createElementNS(svgNamespace, "path");
  path.setAttribute("d", "M14 25.5l7 7 13-15");
  svg.append(path);
  return svg;
}

function createOverlay(label) {
  const overlay = createPart("div", styles.overlay);
  overlay.setAttribute("popover", "manual");
  overlay.setAttribute("role", "status");

  const drop = createPart("span", styles.drop);
  const mark = createPart("span", styles.mark);
  const glow = createPart("span", styles.glow);
  const badge = createPart("span", styles.badge);
  const text = createPart("span", styles.label);
  badge.append(createCheckMark());
  mark.append(glow, badge);
  text.textContent = label;
  overlay.append(drop, mark, text);

  return { overlay, glow, drop, badge, check: badge.firstChild, text };
}

function animateArrival({ glow, badge, check, text }) {
  badge.animate(
    [
      { opacity: 1, transform: "scale(0.18)" },
      { opacity: 1, transform: "scale(1)" },
    ],
    {
      duration: 460,
      easing: "cubic-bezier(0.34, 1.56, 0.64, 1)",
      fill: "forwards",
    },
  );
  badge.animate(
    [
      { opacity: 0.9, transform: "scale(0.9)" },
      { opacity: 0, transform: "scale(1.55)" },
    ],
    {
      duration: 760,
      delay: 140,
      easing: "cubic-bezier(0.16, 1, 0.3, 1)",
      pseudoElement: "::after",
    },
  );
  glow.animate(
    [
      { opacity: 0, transform: "scale(0.4)" },
      { opacity: 1, transform: "scale(1)", offset: 0.4 },
      { opacity: 0.55, transform: "scale(1.15)" },
    ],
    { duration: 900, easing: "ease-out", fill: "forwards" },
  );
  check.animate([{ strokeDashoffset: 34 }, { strokeDashoffset: 0 }], {
    duration: 340,
    delay: 180,
    easing: "cubic-bezier(0.65, 0, 0.35, 1)",
    fill: "forwards",
  });
  text.animate(
    [
      { opacity: 0, transform: "translateY(10px) scale(0.96)" },
      { opacity: 1, transform: "translateY(0) scale(1)" },
    ],
    {
      duration: 320,
      delay: 260,
      easing: "cubic-bezier(0.16, 1, 0.3, 1)",
      fill: "forwards",
    },
  );
}

async function launchDrop({ drop, badge }, button) {
  const from = centerOf(button.getBoundingClientRect());
  const to = centerOf(badge.getBoundingClientRect());
  const lift = Math.min(64, Math.max(24, (from.y - to.y) * 0.18));

  const travel = drop.animate(
    [
      {
        opacity: 1,
        transform: `translate(${from.x}px, ${from.y}px) scale(0.6)`,
      },
      {
        opacity: 1,
        transform: `translate(${from.x}px, ${from.y - lift}px) scale(1.15, 0.9)`,
        offset: 0.24,
      },
      {
        opacity: 1,
        transform: `translate(${to.x}px, ${to.y}px) scale(0.92, 1.12)`,
        offset: 0.92,
      },
      { opacity: 1, transform: `translate(${to.x}px, ${to.y}px) scale(1)` },
    ],
    {
      duration: DROP_TRAVEL_MS,
      easing: "cubic-bezier(0.55, 0, 0.25, 1)",
      fill: "forwards",
    },
  );
  await travel.finished;
  drop.style.opacity = "0";
  travel.cancel();
}

function dismissOverlay(overlay) {
  const exit = overlay.animate(
    [
      { opacity: 1, transform: "scale(1)" },
      { opacity: 0, transform: "scale(0.94)" },
    ],
    { duration: EXIT_MS, easing: "ease-in", fill: "forwards" },
  );
  exit.finished
    .catch(() => {})
    .finally(() => {
      overlay.hidePopover?.();
      overlay.remove();
    });
}

export async function celebrateSave(button, { label = "Salvo" } = {}) {
  if (typeof window === "undefined" || !supportsPopover()) return;

  const parts = createOverlay(label);
  document.body.append(parts.overlay);
  parts.overlay.showPopover();

  if (prefersReducedMotion() || !button?.isConnected) {
    parts.overlay.dataset.phase = "shown";
    await wait(HOLD_MS + 300);
    dismissOverlay(parts.overlay);
    return;
  }

  button.setAttribute("data-save-done", "");
  await wait(DOTS_MERGE_MS);
  button.setAttribute("data-save-launched", "");
  await launchDrop(parts, button);
  animateArrival(parts);
  await wait(HOLD_MS);
  dismissOverlay(parts.overlay);
}

export async function closeDrawerAfterSave(dialog, options) {
  if (!dialog) return;
  const button = dialog.querySelector("[data-save-button]");
  dialog.inert = true;
  try {
    await celebrateSave(button, options);
    await closeAnimatedRightDrawer(dialog);
  } finally {
    window.setTimeout(() => {
      dialog.inert = false;
      button?.removeAttribute("data-save-done");
      button?.removeAttribute("data-save-launched");
    }, BUTTON_RESET_DELAY_MS);
  }
}
