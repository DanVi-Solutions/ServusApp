import { closeAnimatedRightDrawer } from "./rightDrawer";
import styles from "./successCelebration.module.css";

const DOTS_MERGE_MS = 240;
const CONTENT_EXIT_MS = 280;
const HOLD_MS = 820;
const RESET_DELAY_MS = 480;
const SPARK_COUNT = 8;

const EASE_OUT_EXPO = "cubic-bezier(0.16, 1, 0.3, 1)";
const EASE_SPRING = "cubic-bezier(0.34, 1.56, 0.64, 1)";
const EASE_FALL = "cubic-bezier(0.55, 0, 1, 0.45)";
const EASE_RISE = "cubic-bezier(0, 0.55, 0.45, 1)";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const CHECK_PATH = "M14 25.5l7 7 13-15";
const PIN_PATH =
  "M24 44c-1.2 0-15-12.4-15-24a15 15 0 0 1 30 0c0 11.6-13.8 24-15 24z";

const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function createPart(tagName, className) {
  const element = document.createElement(tagName);
  element.className = className;
  return element;
}

function createSvg(className) {
  const svg = document.createElementNS(SVG_NAMESPACE, "svg");
  svg.setAttribute("viewBox", "0 0 48 48");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", className);
  return svg;
}

function createSvgShape(tagName, attributes) {
  const shape = document.createElementNS(SVG_NAMESPACE, tagName);
  Object.entries(attributes).forEach(([name, value]) =>
    shape.setAttribute(name, value),
  );
  return shape;
}

function createCheck() {
  const svg = createSvg(styles.check);
  svg.append(createSvgShape("path", { d: CHECK_PATH }));
  return svg;
}

function createPin() {
  const svg = createSvg(styles.pin);
  svg.append(
    createSvgShape("path", { d: PIN_PATH }),
    createSvgShape("circle", { cx: "24", cy: "20", r: "5.5" }),
  );
  return svg;
}

function createReticle() {
  const reticle = createPart("span", styles.reticle);
  const glyph = createPart("span", styles.qrGlyph);
  const scanline = createPart("span", styles.scanline);
  const corners = ["tl", "tr", "bl", "br"].map((position) => {
    const corner = createPart("span", styles.corner);
    corner.dataset.corner = position;
    return corner;
  });
  reticle.append(glyph, ...corners, scanline);
  return { reticle, glyph, scanline };
}

const PHONE_SHAPES = [
  ["rect", { x: "14", y: "5", width: "20", height: "38", rx: "5" }],
  ["path", { d: "M21 37h6" }],
];
const MONITOR_SHAPES = [
  ["rect", { x: "5", y: "8", width: "38", height: "25", rx: "4" }],
  ["path", { d: "M18 42h12M24 33v9" }],
];

function createDevice(shapes) {
  const svg = createSvg(styles.device);
  svg.append(
    ...shapes.map(([tagName, attributes]) =>
      createSvgShape(tagName, attributes),
    ),
  );
  return svg;
}

function createLink() {
  return {
    phone: createDevice(PHONE_SHAPES),
    monitor: createDevice(MONITOR_SHAPES),
    linkLine: createPart("span", styles.linkLine),
    linkPulse: createPart("span", styles.linkPulse),
  };
}

function createSwap({ from = "", to = "" } = {}) {
  const swapFrom = createPart("span", styles.swapAvatar);
  swapFrom.dataset.role = "from";
  swapFrom.textContent = from;
  const swapTo = createPart("span", styles.swapAvatar);
  swapTo.dataset.role = "to";
  swapTo.textContent = to;
  return { swapFrom, swapTo };
}

function buildStage({ variant, label, caption, people }) {
  const stage = createPart("div", styles.stage);
  stage.dataset.variant = variant;
  stage.setAttribute("role", "status");
  stage.setAttribute("aria-live", "polite");

  const figure = createPart("span", styles.figure);
  const glow = createPart("span", styles.glow);
  const ripple = createPart("span", styles.ripple);
  const sparks = Array.from({ length: SPARK_COUNT }, () =>
    createPart("i", styles.spark),
  );
  const badge = createPart("span", styles.badge);
  const check = createCheck();
  badge.append(check);
  figure.append(glow, ripple, ...sparks, badge);

  const parts = { stage, glow, ripple, sparks, badge, check };

  if (variant === "check-in") {
    parts.pinShadow = createPart("span", styles.pinShadow);
    parts.pin = createPin();
    figure.append(parts.pinShadow, parts.pin);
  }

  if (variant === "qr") {
    Object.assign(parts, createReticle());
    figure.append(parts.reticle);
  }

  if (variant === "connect") {
    const link = createLink();
    Object.assign(parts, link);
    figure.append(link.linkLine, link.linkPulse, link.phone, link.monitor);
  }

  if (variant === "swap") {
    const swap = createSwap(people);
    Object.assign(parts, swap);
    figure.append(swap.swapFrom, swap.swapTo);
  }

  parts.label = createPart("strong", styles.label);
  parts.label.textContent = label;
  parts.caption = createPart("span", styles.caption);
  parts.caption.textContent = caption;

  stage.append(figure, parts.label, parts.caption);
  return parts;
}

function placeStage(container, stage) {
  stage.style.top = `${container.scrollTop}px`;
  stage.style.height = `${container.clientHeight}px`;
}

function fadeOutContent(container, stage, duration) {
  return Array.from(container.children)
    .filter((child) => child !== stage && child.tagName !== "DIALOG")
    .map((child) =>
      child.animate(
        [
          { opacity: 1, filter: "blur(0)", transform: "none" },
          { opacity: 0, filter: "blur(6px)", transform: "scale(0.97)" },
        ],
        {
          duration,
          easing: "cubic-bezier(0.4, 0, 1, 1)",
          fill: "forwards",
        },
      ),
    );
}

async function dropPin({ pin, pinShadow }) {
  const fall = pin.animate(
    [
      {
        opacity: 0,
        transform: "translateY(-120px) scale(0.92)",
        easing: EASE_FALL,
      },
      {
        opacity: 1,
        transform: "translateY(0) scale(1.12, 0.86)",
        offset: 0.55,
        easing: EASE_RISE,
      },
      {
        opacity: 1,
        transform: "translateY(-14px) scale(0.96, 1.05)",
        offset: 0.78,
        easing: EASE_FALL,
      },
      { opacity: 1, transform: "translateY(0) scale(1)" },
    ],
    { duration: 640, fill: "forwards" },
  );
  pinShadow.animate(
    [
      { opacity: 0, transform: "scale(0.3)" },
      { opacity: 1, transform: "scale(1.15)", offset: 0.55 },
      { opacity: 0.6, transform: "scale(0.8)", offset: 0.78 },
      { opacity: 0.9, transform: "scale(1)" },
    ],
    { duration: 640, fill: "forwards" },
  );
  await fall.finished;

  pin.animate(
    [
      { opacity: 1, transform: "translateY(0) scale(1)" },
      { opacity: 0, transform: "translateY(8px) scale(0.4)" },
    ],
    { duration: 220, easing: "ease-in", fill: "forwards" },
  );
  pinShadow.animate([{ opacity: 0.9 }, { opacity: 0 }], {
    duration: 220,
    fill: "forwards",
  });
}

async function scanCode({ reticle, glyph, scanline }) {
  reticle.animate(
    [
      { opacity: 0, transform: "scale(1.5) rotate(-8deg)" },
      { opacity: 1, transform: "scale(1) rotate(0deg)" },
    ],
    { duration: 420, easing: EASE_OUT_EXPO, fill: "forwards" },
  );
  glyph.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: 300,
    delay: 120,
    fill: "forwards",
  });
  await wait(260);

  const travel = reticle.clientHeight - 14;
  const sweep = scanline.animate(
    [
      { opacity: 0, transform: "translateY(6px)" },
      { opacity: 1, offset: 0.15 },
      { opacity: 1, offset: 0.85 },
      { opacity: 0, transform: `translateY(${travel}px)` },
    ],
    {
      duration: 620,
      easing: "cubic-bezier(0.45, 0, 0.55, 1)",
      fill: "forwards",
    },
  );
  await sweep.finished;

  glyph.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: 180,
    fill: "forwards",
  });
  reticle.animate(
    [
      { opacity: 1, transform: "scale(1)" },
      { opacity: 1, transform: "scale(0.84)", offset: 0.45 },
      { opacity: 0, transform: "scale(1.2)" },
    ],
    { duration: 560, easing: EASE_OUT_EXPO, fill: "forwards" },
  );
}

async function linkDevices({ phone, monitor, linkLine, linkPulse }) {
  const enter = { duration: 420, easing: EASE_OUT_EXPO, fill: "forwards" };
  phone.animate(
    [
      { opacity: 0, transform: "translateX(-120px)" },
      { opacity: 1, transform: "translateX(-72px)" },
    ],
    enter,
  );
  monitor.animate(
    [
      { opacity: 0, transform: "translateX(120px)" },
      { opacity: 1, transform: "translateX(72px)" },
    ],
    enter,
  );
  await wait(300);

  linkLine.animate(
    [
      { opacity: 0, transform: "scaleX(0)" },
      { opacity: 1, transform: "scaleX(1)" },
    ],
    { duration: 260, easing: EASE_OUT_EXPO, fill: "forwards" },
  );
  const pulse = linkPulse.animate(
    [
      { opacity: 0, transform: "translateX(-44px)" },
      { opacity: 1, offset: 0.15 },
      { opacity: 1, offset: 0.85 },
      { opacity: 0, transform: "translateX(44px)" },
    ],
    { duration: 440, delay: 120, iterations: 2, easing: "ease-in-out" },
  );
  await pulse.finished;

  const collapse = { duration: 300, easing: EASE_FALL, fill: "forwards" };
  phone.animate(
    [
      { opacity: 1, transform: "translateX(-72px)" },
      { opacity: 0, transform: "translateX(-8px) scale(0.4)" },
    ],
    collapse,
  );
  monitor.animate(
    [
      { opacity: 1, transform: "translateX(72px)" },
      { opacity: 0, transform: "translateX(8px) scale(0.4)" },
    ],
    collapse,
  );
  linkLine.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: 200,
    fill: "forwards",
  });
  await wait(180);
}

async function swapPeople({ swapFrom, swapTo }) {
  const enter = { duration: 380, easing: EASE_OUT_EXPO, fill: "forwards" };
  swapFrom.animate(
    [
      { opacity: 0, transform: "translateX(-40px) scale(0.6)" },
      { opacity: 1, transform: "translateX(-40px) scale(1)" },
    ],
    enter,
  );
  swapTo.animate(
    [
      { opacity: 0, transform: "translateX(40px) scale(0.6)" },
      { opacity: 1, transform: "translateX(40px) scale(1)" },
    ],
    enter,
  );
  await wait(440);

  const arc = {
    duration: 640,
    easing: "cubic-bezier(0.65, 0, 0.35, 1)",
    fill: "forwards",
  };
  swapFrom.animate(
    [
      { opacity: 1, transform: "translate(-40px, 0) scale(1)" },
      { opacity: 1, transform: "translate(0, -30px) scale(0.9)", offset: 0.5 },
      { opacity: 1, transform: "translate(40px, 0) scale(1)" },
    ],
    arc,
  );
  const crossing = swapTo.animate(
    [
      { opacity: 1, transform: "translate(40px, 0) scale(1)" },
      { opacity: 1, transform: "translate(0, 30px) scale(1.1)", offset: 0.5 },
      { opacity: 1, transform: "translate(-40px, 0) scale(1)" },
    ],
    arc,
  );
  await crossing.finished;

  swapFrom.animate(
    [
      { opacity: 1, transform: "translate(40px, 0) scale(1)" },
      { opacity: 0, transform: "translate(70px, 0) scale(0.5)" },
    ],
    { duration: 280, easing: "ease-in", fill: "forwards" },
  );
  swapTo.animate(
    [
      { opacity: 1, transform: "translate(-40px, 0) scale(1)" },
      { opacity: 0, transform: "translate(0, 0) scale(1.7)" },
    ],
    { duration: 360, easing: EASE_OUT_EXPO, fill: "forwards" },
  );
  await wait(160);
}

const INTROS = {
  "check-in": dropPin,
  qr: scanCode,
  connect: linkDevices,
  swap: swapPeople,
};

function revealBadge(
  { glow, ripple, sparks, badge, check, label, caption },
  scale = 1,
) {
  const t = (ms) => Math.round(ms * scale);
  badge.animate(
    [
      { opacity: 1, transform: "scale(0.2)" },
      { opacity: 1, transform: "scale(1)" },
    ],
    { duration: t(500), easing: EASE_SPRING, fill: "forwards" },
  );
  glow.animate(
    [
      { opacity: 0, transform: "scale(0.4)" },
      { opacity: 1, transform: "scale(1)", offset: 0.4 },
      { opacity: 0.6, transform: "scale(1.12)" },
    ],
    { duration: t(900), easing: "ease-out", fill: "forwards" },
  );
  ripple.animate(
    [
      { opacity: 0.8, transform: "scale(0.9)" },
      { opacity: 0, transform: "scale(1.75)" },
    ],
    { duration: t(780), delay: t(120), easing: EASE_OUT_EXPO },
  );
  sparks.forEach((spark, index) => {
    const angle = (360 / SPARK_COUNT) * index + 22.5;
    const distance = index % 2 ? 60 : 76;
    spark.animate(
      [
        { opacity: 0, transform: `rotate(${angle}deg) translateY(-34px)` },
        {
          opacity: 1,
          transform: `rotate(${angle}deg) translateY(-42px)`,
          offset: 0.15,
        },
        {
          opacity: 0,
          transform: `rotate(${angle}deg) translateY(-${distance}px) scale(0)`,
        },
      ],
      {
        duration: t(680),
        delay: t(140),
        easing: EASE_OUT_EXPO,
        fill: "forwards",
      },
    );
  });
  check.animate([{ strokeDashoffset: 34 }, { strokeDashoffset: 0 }], {
    duration: t(360),
    delay: t(200),
    easing: "cubic-bezier(0.65, 0, 0.35, 1)",
    fill: "forwards",
  });
  [label, caption].forEach((text, index) =>
    text.animate(
      [
        { opacity: 0, transform: "translateY(10px)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      {
        duration: t(340),
        delay: t(260 + index * 80),
        easing: EASE_OUT_EXPO,
        fill: "forwards",
      },
    ),
  );
}

export async function playSuccessInside(
  container,
  { variant = "save", label = "Salvo", caption = "", people, fast = false } = {},
) {
  if (typeof window === "undefined" || !container) return () => {};

  const parts = buildStage({ variant, label, caption, people });
  placeStage(container, parts.stage);
  container.append(parts.stage);

  const reducedMotion = prefersReducedMotion();
  const contentExitMs = fast ? 120 : CONTENT_EXIT_MS;
  const holdMs = fast ? 300 : HOLD_MS;
  const scale = fast ? 0.48 : 1;

  const contentAnimations = fadeOutContent(
    container,
    parts.stage,
    reducedMotion ? 1 : contentExitMs,
  );
  const restore = () => {
    contentAnimations.forEach((animation) => animation.cancel());
    parts.stage.remove();
  };

  if (reducedMotion) {
    parts.stage.dataset.phase = "shown";
    await wait(fast ? 260 : HOLD_MS + 300);
    return restore;
  }

  await wait(contentExitMs * 0.55);
  await INTROS[variant]?.(parts);
  if (variant !== "save") navigator.vibrate?.([14, 60, 24]);
  revealBadge(parts, scale);
  await wait(holdMs);
  return restore;
}

async function celebrateThenClose(dialog, options, close) {
  if (!dialog) return;
  const button = dialog.querySelector("[data-save-button]");
  let restore = null;
  dialog.inert = true;
  try {
    if (button && !prefersReducedMotion()) {
      button.setAttribute("data-save-done", "");
      await wait(options?.fast ? 80 : DOTS_MERGE_MS);
    }
    restore = await playSuccessInside(dialog, options);
    await close(dialog);
  } finally {
    window.setTimeout(() => {
      restore?.();
      dialog.inert = false;
      button?.removeAttribute("data-save-done");
    }, RESET_DELAY_MS);
  }
}

export function closeDrawerAfterSave(dialog, options) {
  return celebrateThenClose(dialog, options, closeAnimatedRightDrawer);
}

export function closeDialogWithSuccess(
  dialog,
  options,
  returnValue = "confirm",
) {
  return celebrateThenClose(dialog, options, (target) =>
    target.close(returnValue),
  );
}
