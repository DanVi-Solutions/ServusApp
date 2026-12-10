import {
  drawBrandBackground,
  drawServusLogo,
  logoHeightFor,
} from "@/features/exports/brandArtwork";
import {
  fontSpec,
  loadDocumentFonts,
} from "@/features/exports/canvasPrimitives";
import { BRAND_INK } from "@/components/brand/servusBrand";
import { generateQrMatrix } from "@/features/schedules/utils/qrCode";

const POSTER_WIDTH = 1240;
const POSTER_HEIGHT = 1754;
const FOOTER_HEIGHT = 300;
const FOOTER_RIBBON_OFFSET = 320;
const QR_SIZE = 900;
const QR_QUIET_MODULES = 2;
const RAW_QR_SIZE = 1024;
const SUBTLE_INK = "#5b6170";

function canvasToBlob(canvas) {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

function triggerDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function createCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Não foi possível inicializar a geração da imagem.");
  }
  return { canvas, ctx };
}

function drawQrModules(
  ctx,
  modules,
  count,
  boxX,
  boxY,
  boxSize,
  quietModules,
  color,
) {
  const totalModules = count + quietModules * 2;
  const moduleSize = Math.floor(boxSize / totalModules);
  const qrDrawSize = moduleSize * count;
  const originX = Math.floor(boxX + (boxSize - qrDrawSize) / 2);
  const originY = Math.floor(boxY + (boxSize - qrDrawSize) / 2);

  ctx.fillStyle = color;
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (!modules[row][col]) continue;
      ctx.fillRect(
        originX + col * moduleSize,
        originY + row * moduleSize,
        moduleSize,
        moduleSize,
      );
    }
  }
}

function drawCenteredRuns(ctx, runs, centerX, y) {
  const widths = runs.map(({ font, text }) => {
    ctx.font = font;
    return ctx.measureText(text).width;
  });
  let x = centerX - widths.reduce((sum, width) => sum + width, 0) / 2;

  ctx.save();
  ctx.textAlign = "left";
  runs.forEach(({ font, color, text }, index) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    x += widths[index];
  });
  ctx.restore();
}

function drawBrandFooter(ctx) {
  const top = POSTER_HEIGHT - FOOTER_HEIGHT;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top, POSTER_WIDTH, FOOTER_HEIGHT);
  ctx.clip();
  ctx.translate(0, top - FOOTER_RIBBON_OFFSET);
  drawBrandBackground(ctx, POSTER_WIDTH, FOOTER_RIBBON_OFFSET + FOOTER_HEIGHT);
  ctx.restore();

  const logoWidth = 300;
  const logoHeight = logoHeightFor(logoWidth);
  drawServusLogo(
    ctx,
    (POSTER_WIDTH - logoWidth) / 2,
    top + (FOOTER_HEIGHT - logoHeight) / 2,
    logoWidth,
  );
}

export async function renderServusCheckInPosterBlob(code) {
  if (!code) {
    throw new Error("QR Code de check-in indisponível.");
  }

  await loadDocumentFonts();
  const { modules, size: count } = generateQrMatrix(code);
  const { canvas, ctx } = createCanvas(POSTER_WIDTH, POSTER_HEIGHT);
  const centerX = POSTER_WIDTH / 2;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = BRAND_INK;
  ctx.font = fontSpec(800, 104);
  ctx.fillText("Faça seu check-in", centerX, 218);

  const regular = fontSpec(500, 36);
  drawCenteredRuns(
    ctx,
    [
      { font: regular, color: SUBTLE_INK, text: "Abra o Servus, toque em " },
      { font: fontSpec(700, 36), color: BRAND_INK, text: "Fazer check-in" },
    ],
    centerX,
    302,
  );
  ctx.fillStyle = SUBTLE_INK;
  ctx.font = regular;
  ctx.fillText("e aponte a câmera para o código.", centerX, 352);

  const textBottom = 352;
  const footerTop = POSTER_HEIGHT - FOOTER_HEIGHT;
  const qrY = Math.round((textBottom + footerTop - QR_SIZE) / 2);
  drawQrModules(
    ctx,
    modules,
    count,
    (POSTER_WIDTH - QR_SIZE) / 2,
    qrY,
    QR_SIZE,
    QR_QUIET_MODULES,
    BRAND_INK,
  );

  drawBrandFooter(ctx);

  const blob = await canvasToBlob(canvas);
  if (!blob) {
    throw new Error("Não foi possível gerar a imagem do banner.");
  }
  return blob;
}

export async function exportServusCheckInPoster(code) {
  const blob = await renderServusCheckInPosterBlob(code);
  const fileName = "servus-banner-check-in.png";
  triggerDownload(blob, fileName);
  return fileName;
}

export async function exportRawCheckInQr(code) {
  if (!code) {
    throw new Error("QR Code de check-in indisponível para exportação.");
  }

  const { modules, size: count } = generateQrMatrix(code);
  const { canvas, ctx } = createCanvas(RAW_QR_SIZE, RAW_QR_SIZE);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, RAW_QR_SIZE, RAW_QR_SIZE);
  drawQrModules(ctx, modules, count, 0, 0, RAW_QR_SIZE, 4, "#000000");

  const blob = await canvasToBlob(canvas);
  if (!blob) {
    throw new Error("Não foi possível gerar a imagem do QR Code.");
  }

  const fileName = "servus-qrcode-check-in-puro.png";
  triggerDownload(blob, fileName);
  return fileName;
}
