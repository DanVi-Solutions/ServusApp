"use client";

import { useCallback, useEffect, useRef } from "react";
import { isCameraApiSupported } from "@/lib/deviceCamera";

const SCAN_INTERVAL_MS = 180;
const MAX_SCAN_DIMENSION = 720;

export const SCANNER_START = Object.freeze({
  SCANNING: "scanning",
  DENIED: "denied",
  UNSUPPORTED: "unsupported",
  NO_CAMERA: "no-camera",
  FAILED: "failed",
  CANCELLED: "cancelled",
});

async function createQrDetector() {
  if (typeof window.BarcodeDetector?.getSupportedFormats !== "function") {
    return null;
  }
  const formats = await window.BarcodeDetector.getSupportedFormats().catch(
    () => [],
  );
  return formats.includes("qr_code")
    ? new window.BarcodeDetector({ formats: ["qr_code"] })
    : null;
}

async function loadJsQr() {
  const mod = await import("jsqr");
  return mod.default || mod;
}

function requestRearCamera() {
  return navigator.mediaDevices
    .getUserMedia({
      video: { facingMode: { ideal: "environment" } },
      audio: false,
    })
    .catch((err) => {
      if (err?.name !== "OverconstrainedError") throw err;
      return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    });
}

function startResultOf(error) {
  const name = error?.name || "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return SCANNER_START.DENIED;
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return SCANNER_START.NO_CAMERA;
  }
  return SCANNER_START.FAILED;
}

export function useQrScanner({ onDetected }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const canvasRef = useRef(null);
  const timerRef = useRef(null);
  const detectorRef = useRef(null);
  const jsQrRef = useRef(null);
  const isScanningRef = useRef(false);
  const attemptRef = useRef(0);
  const onDetectedRef = useRef(onDetected);

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  const pause = useCallback(() => {
    isScanningRef.current = false;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    attemptRef.current += 1;
    pause();

    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      streamRef.current = null;
    }

    const video = videoRef.current;
    if (video) {
      video.pause?.();
      video.srcObject = null;
    }
  }, [pause]);

  const decodeCurrentFrame = useCallback(async () => {
    const video = videoRef.current;
    if (
      !video ||
      video.readyState < 2 ||
      video.videoWidth === 0 ||
      video.videoHeight === 0
    ) {
      return "";
    }

    if (detectorRef.current) {
      const codes = await detectorRef.current.detect(video).catch(() => []);
      const found = codes.find((item) => item?.rawValue)?.rawValue;
      if (found) return found.trim();
    }

    jsQrRef.current ??= await loadJsQr();

    const scale = Math.min(
      1,
      MAX_SCAN_DIMENSION / Math.max(video.videoWidth, video.videoHeight),
    );
    const width = Math.max(1, Math.round(video.videoWidth * scale));
    const height = Math.max(1, Math.round(video.videoHeight * scale));

    canvasRef.current ??= document.createElement("canvas");
    const canvas = canvasRef.current;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return "";

    ctx.drawImage(video, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);
    const result = jsQrRef.current(imageData.data, width, height, {
      inversionAttempts: "dontInvert",
    });

    return result?.data ? String(result.data).trim() : "";
  }, []);

  const resume = useCallback(() => {
    if (!streamRef.current) return false;
    pause();
    isScanningRef.current = true;

    const tick = async () => {
      if (!isScanningRef.current) return;

      const detected = await decodeCurrentFrame().catch(() => "");
      if (detected && isScanningRef.current) {
        if (await onDetectedRef.current?.(detected)) {
          pause();
          return;
        }
      }

      if (isScanningRef.current) {
        timerRef.current = window.setTimeout(tick, SCAN_INTERVAL_MS);
      }
    };

    timerRef.current = window.setTimeout(tick, SCAN_INTERVAL_MS);
    return true;
  }, [decodeCurrentFrame, pause]);

  const start = useCallback(async () => {
    if (!isCameraApiSupported()) return SCANNER_START.UNSUPPORTED;

    stop();
    const attempt = attemptRef.current;

    let stream;
    try {
      if (!detectorRef.current && !jsQrRef.current) {
        detectorRef.current = await createQrDetector();
        if (!detectorRef.current) jsQrRef.current = await loadJsQr();
      }
      stream = await requestRearCamera();
    } catch (error) {
      return startResultOf(error);
    }

    const video = videoRef.current;
    if (attempt !== attemptRef.current || !video) {
      for (const track of stream.getTracks()) track.stop();
      return SCANNER_START.CANCELLED;
    }

    streamRef.current = stream;
    video.srcObject = stream;
    await video.play().catch(() => {});
    resume();
    return SCANNER_START.SCANNING;
  }, [resume, stop]);

  useEffect(() => stop, [stop]);

  return { videoRef, start, stop, pause, resume };
}
