import { createRandomRibbon } from "./randomRibbonPath";

const MAX_FRAME_SECONDS = 0.05;
const RESIZE_TOLERANCE_PX = 24;
const MAX_AVOIDED_EDGES = 4;

const between = (min, max) => min + Math.random() * (max - min);
const ease = (progress) => (1 - Math.cos(Math.PI * progress)) / 2;

function measureScene(canvas, thicknessScale) {
  const { width, height } = canvas.getBoundingClientRect();
  const scale = Math.max(width / 2000, height / 1493);
  return {
    width,
    height,
    thickness: Math.max(30, 130 * scale * thicknessScale),
  };
}

function prepareContext(canvas, { width, height }, opacity) {
  const density = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);

  const context = canvas.getContext("2d");
  const colors = window.getComputedStyle(canvas);
  const gradient = context.createLinearGradient(0, 0, width, 0);
  gradient.addColorStop(0, colors.getPropertyValue("--ribbon-from").trim());
  gradient.addColorStop(1, colors.getPropertyValue("--ribbon-to").trim());

  context.setTransform(density, 0, 0, density, 0, 0);
  context.globalAlpha = opacity;
  context.lineJoin = "round";
  context.strokeStyle = gradient;
  return context;
}

function createRibbon(scene, others, delay) {
  const usedEdges = [
    ...new Set(others.filter(Boolean).map((other) => other.edge)),
  ];
  const avoidEdges =
    usedEdges.length >= MAX_AVOIDED_EDGES
      ? usedEdges.slice(-(MAX_AVOIDED_EDGES - 1))
      : usedEdges;
  const thickness = scene.thickness * between(0.8, 1.1);
  const { edge, path, length } = createRandomRibbon({
    ...scene,
    thickness,
    avoidEdges,
  });
  const speed = ((scene.width + scene.height) / 2) * between(0.4, 0.62);
  const drawing = Math.max(2.4, length / speed);
  const holding = between(0.4, 2.2);
  const undoing = drawing * between(0.65, 0.95);
  return {
    edge,
    path,
    length,
    thickness,
    drawing,
    holding,
    undoing,
    age: -delay,
    dissolve: null,
  };
}

function lifecycleSegment({ age, drawing, holding, undoing }, exit) {
  if (age <= 0) return null;
  if (age < drawing) return { tail: 0, head: ease(age / drawing) };
  if (age < drawing + holding) return { tail: 0, head: 1 };
  const progress = ease(Math.min(1, (age - drawing - holding) / undoing));
  return exit === "trail"
    ? { tail: progress, head: 1 }
    : { tail: 0, head: 1 - progress };
}

function segmentOf(ribbon, exit) {
  if (!ribbon.dissolve) return lifecycleSegment(ribbon, exit);
  const { from, age, duration } = ribbon.dissolve;
  const progress = ease(Math.min(1, age / duration));
  return {
    tail: from.tail + (from.head - from.tail) * progress,
    head: from.head,
  };
}

const isFinished = (ribbon) =>
  ribbon.dissolve
    ? ribbon.dissolve.age >= ribbon.dissolve.duration
    : ribbon.age >= ribbon.drawing + ribbon.holding + ribbon.undoing;

function paint(context, scene, ribbons, exit) {
  context.clearRect(0, 0, scene.width, scene.height);
  for (const ribbon of ribbons) {
    const segment = segmentOf(ribbon, exit);
    if (!segment) continue;
    const visible = (segment.head - segment.tail) * ribbon.length;
    if (visible <= 0) continue;
    context.lineWidth = ribbon.thickness;
    context.setLineDash([visible, ribbon.length * 3]);
    context.lineDashOffset = -segment.tail * ribbon.length;
    context.stroke(ribbon.path);
  }
}

export function createRibbonAnimation(
  canvas,
  {
    count = 3,
    stillCount = 2,
    opacity = 0.75,
    thicknessScale = 1,
    exit = "retract",
    respawnDelay = [0.2, 1.8],
  } = {},
) {
  let scene = measureScene(canvas, thicknessScale);
  let context = null;
  let ribbons = [];
  let frameId = null;
  let lastTime = 0;
  let isStill = false;
  let isDissolved = false;

  function populate(total) {
    ribbons = [];
    for (let i = 0; i < total; i += 1) {
      ribbons.push(createRibbon(scene, ribbons, i * between(1.1, 2.2)));
    }
  }

  function tick(time) {
    const elapsed = Math.min(MAX_FRAME_SECONDS, (time - lastTime) / 1000);
    lastTime = time;
    ribbons.forEach((ribbon, index) => {
      if (ribbon.dissolve) ribbon.dissolve.age += elapsed;
      else ribbon.age += elapsed;
      if (isFinished(ribbon)) {
        ribbons[index] = isDissolved
          ? null
          : createRibbon(scene, ribbons, between(...respawnDelay));
      }
    });
    ribbons = ribbons.filter(Boolean);
    paint(context, scene, ribbons, exit);
    if (isDissolved && ribbons.length === 0) {
      frameId = null;
      return;
    }
    frameId = window.requestAnimationFrame(tick);
  }

  const animation = {
    pause() {
      window.cancelAnimationFrame(frameId);
      frameId = null;
    },
    resume() {
      if (frameId !== null || !context || isStill) return;
      if (isDissolved && ribbons.length === 0) return;
      lastTime = performance.now();
      frameId = window.requestAnimationFrame(tick);
    },
    start({ still, dissolved = isDissolved }) {
      animation.pause();
      isStill = still;
      isDissolved = dissolved;
      scene = measureScene(canvas, thicknessScale);
      if (!scene.width || !scene.height) return;
      context = prepareContext(canvas, scene, opacity);
      if (isDissolved) {
        ribbons = [];
        paint(context, scene, ribbons, exit);
        return;
      }
      populate(still ? stillCount : count);
      if (still) {
        ribbons.forEach((ribbon) => (ribbon.age = ribbon.drawing));
        paint(context, scene, ribbons, exit);
      } else {
        animation.resume();
      }
    },
    dissolve(duration) {
      if (isDissolved) return;
      isDissolved = true;
      if (!context) return;
      if (isStill) {
        ribbons = [];
        paint(context, scene, ribbons, exit);
        return;
      }
      ribbons = ribbons.flatMap((ribbon) => {
        const from = segmentOf(ribbon, exit);
        if (!from || from.head <= from.tail) return [];
        return [{ ...ribbon, dissolve: { from, age: 0, duration } }];
      });
      animation.resume();
    },
    restore() {
      if (!isDissolved) return;
      isDissolved = false;
      if (!context) return;
      animation.start({ still: isStill, dissolved: false });
    },
    wasResized() {
      const { width, height } = measureScene(canvas, thicknessScale);
      return (
        Math.abs(width - scene.width) > RESIZE_TOLERANCE_PX ||
        Math.abs(height - scene.height) > RESIZE_TOLERANCE_PX
      );
    },
  };
  return animation;
}
