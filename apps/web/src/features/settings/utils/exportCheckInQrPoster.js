import {
  drawBrandBackground,
  drawServusLogo,
  logoHeightFor,
} from "@/features/exports/brandArtwork";
import {
  fillRoundedRect,
  fontSpec,
  loadDocumentFonts,
  strokeRoundedRect,
  wrapLines,
} from "@/features/exports/canvasPrimitives";
import { generateQrMatrix } from "@/features/schedules/utils/qrCode";

const POSTER_WIDTH = 1200;
const POSTER_HEIGHT = 1600;
const RAW_QR_SIZE = 1024;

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

function drawQrModules(ctx, modules, count, boxX, boxY, boxSize, quietModules, color) {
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
        moduleSize
      );
    }
  }
}

export async function renderServusCheckInPosterBlob(code) {
  if (!code) {
    throw new Error("QR Code de check-in indisponível.");
  }

  await loadDocumentFonts();

  const { modules, size: count } = generateQrMatrix(code);

  const canvas = document.createElement("canvas");
  canvas.width = POSTER_WIDTH;
  canvas.height = POSTER_HEIGHT;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Não foi possível inicializar a geração da imagem.");
  }

  drawBrandBackground(ctx, POSTER_WIDTH, POSTER_HEIGHT);

  const logoWidth = 236;
  const logoHeight = logoHeightFor(logoWidth);
  const logoY = 66;
  drawServusLogo(ctx, (POSTER_WIDTH - logoWidth) / 2, logoY, logoWidth);

  const pillText = "CHECK-IN PRESENCIAL";
  ctx.font = fontSpec(700, 20);
  const pillW = Math.ceil(ctx.measureText(pillText).width) + 46;
  const pillH = 40;
  const pillX = (POSTER_WIDTH - pillW) / 2;
  const pillY = Math.round(logoY + logoHeight + 34);
  fillRoundedRect(ctx, pillX, pillY, pillW, pillH, 20, "rgba(21, 112, 242, 0.22)");
  strokeRoundedRect(ctx, pillX, pillY, pillW, pillH, 20, {
    color: "rgba(108, 176, 255, 0.52)",
    lineWidth: 1.5,
  });

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#8bc2ff";
  ctx.fillText(pillText, POSTER_WIDTH / 2, pillY + pillH / 2 + 1);

  ctx.textBaseline = "top";
  ctx.fillStyle = "#f3f6fc";
  ctx.font = fontSpec(800, 56);
  ctx.fillText("Check-in de Voluntários", POSTER_WIDTH / 2, pillY + pillH + 22);

  ctx.fillStyle = "#b9c6dd";
  ctx.font = fontSpec(500, 25);
  const subtitleLines = wrapLines(
    ctx,
    "Escaneie este código com a câmera do celular para confirmar sua presença",
    940
  );
  let textY = pillY + pillH + 98;
  for (const line of subtitleLines) {
    ctx.fillText(line, POSTER_WIDTH / 2, textY);
    textY += 34;
  }

  // QR Code Card
  const frameSize = 680;
  const frameX = (POSTER_WIDTH - frameSize) / 2;
  const frameY = Math.max(412, textY + 26);

  fillRoundedRect(ctx, frameX - 14, frameY - 14, frameSize + 28, frameSize + 28, 38, "rgba(11, 18, 34, 0.72)");
  strokeRoundedRect(ctx, frameX - 14, frameY - 14, frameSize + 28, frameSize + 28, 38, {
    color: "rgba(128, 170, 255, 0.3)",
    lineWidth: 2,
  });

  fillRoundedRect(ctx, frameX, frameY, frameSize, frameSize, 28, "#ffffff");
  drawQrModules(ctx, modules, count, frameX, frameY, frameSize, 4, "#0b1222");

  // Instructions Card
  const stepsX = 112;
  const stepsY = frameY + frameSize + 52;
  const stepsW = POSTER_WIDTH - stepsX * 2;
  const stepsH = 264;

  fillRoundedRect(ctx, stepsX, stepsY, stepsW, stepsH, 24, "rgba(11, 18, 34, 0.78)");
  strokeRoundedRect(ctx, stepsX, stepsY, stepsW, stepsH, 24, {
    color: "rgba(128, 170, 255, 0.24)",
    lineWidth: 1.5,
  });

  ctx.fillStyle = "#6cb0ff";
  ctx.font = fontSpec(700, 26);
  ctx.fillText("Como registrar sua presença", POSTER_WIDTH / 2, stepsY + 34);

  ctx.fillStyle = "#e2e8f0";
  ctx.font = fontSpec(500, 24);
  ctx.fillText("1. Abra o Servus no celular e acesse a aba Escala do mês", POSTER_WIDTH / 2, stepsY + 92);
  ctx.fillText("2. Toque em \"Fazer check-in\" e permita o uso da câmera", POSTER_WIDTH / 2, stepsY + 140);
  ctx.fillText("3. Aponte a câmera para este QR Code", POSTER_WIDTH / 2, stepsY + 188);

  ctx.fillStyle = "#8fa0bf";
  ctx.font = fontSpec(500, 20);
  ctx.fillText(
    "A confirmação presencial é feita exclusivamente pelo celular com este código oficial.",
    POSTER_WIDTH / 2,
    POSTER_HEIGHT - 74
  );

  const blob = await canvasToBlob(canvas);
  if (!blob) {
    throw new Error("Não foi possível gerar a imagem do cartaz.");
  }
  return blob;
}

export async function exportServusCheckInPoster(code) {
  const blob = await renderServusCheckInPosterBlob(code);
  const fileName = "servus-cartaz-check-in.png";
  triggerDownload(blob, fileName);
  return fileName;
}

export async function exportRawCheckInQr(code) {
  if (!code) {
    throw new Error("QR Code de check-in indisponível para exportação.");
  }

  const { modules, size: count } = generateQrMatrix(code);

  const canvas = document.createElement("canvas");
  canvas.width = RAW_QR_SIZE;
  canvas.height = RAW_QR_SIZE;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Não foi possível inicializar a geração da imagem.");
  }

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
