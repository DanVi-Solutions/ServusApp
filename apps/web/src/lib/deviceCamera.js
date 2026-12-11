export const CHECK_IN_QR_PREFIX = "SERVUS:CI:";
export const LOGIN_QR_PREFIX = "SERVUS:LOGIN:";

export function isServusLoginQr(rawValue) {
  return typeof rawValue === "string" && rawValue.trim().startsWith(LOGIN_QR_PREFIX);
}

export function isServusCheckInQr(rawValue) {
  return (
    typeof rawValue === "string" &&
    rawValue.trim().startsWith(CHECK_IN_QR_PREFIX)
  );
}

export function isMobileDevice() {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }

  if (navigator.userAgentData?.mobile === true) {
    return true;
  }

  const ua = navigator.userAgent || "";
  const isTouchDevice =
    (navigator.maxTouchPoints ?? 0) > 0 ||
    Boolean(window.matchMedia?.("(any-pointer: coarse)")?.matches);

  if (!isTouchDevice) {
    return false;
  }

  const isMobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
    ua
  );
  const isIpadOsDesktopUa =
    navigator.platform === "MacIntel" && (navigator.maxTouchPoints ?? 0) > 1;

  return isMobileUa || isIpadOsDesktopUa;
}

export function isCameraApiSupported() {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }

  return (
    Boolean(window.isSecureContext) &&
    typeof navigator.mediaDevices?.getUserMedia === "function"
  );
}

export async function queryCameraPermissionState() {
  if (
    typeof navigator === "undefined" ||
    typeof navigator.permissions?.query !== "function"
  ) {
    return "unknown";
  }

  try {
    const status = await navigator.permissions.query({ name: "camera" });
    if (
      status?.state === "granted" ||
      status?.state === "denied" ||
      status?.state === "prompt"
    ) {
      return status.state;
    }
    return "unknown";
  } catch {
    return "unknown";
  }
}
