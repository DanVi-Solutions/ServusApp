export const DEVICE_KIND = Object.freeze({
  PHONE: "phone",
  TABLET: "tablet",
  COMPUTER: "computer",
});

const BROWSERS = [
  [/Edg(A|iOS)?\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
];

function browserOf(userAgent) {
  return BROWSERS.find(([pattern]) => pattern.test(userAgent))?.[1] ?? null;
}

function systemOf(userAgent) {
  if (/iPhone|iPod/.test(userAgent)) {
    return { name: "iPhone", kind: DEVICE_KIND.PHONE };
  }
  if (/iPad/.test(userAgent)) return { name: "iPad", kind: DEVICE_KIND.TABLET };
  if (/Android/.test(userAgent)) {
    return {
      name: "Android",
      kind: /Mobile/.test(userAgent) ? DEVICE_KIND.PHONE : DEVICE_KIND.TABLET,
    };
  }
  if (/Windows/.test(userAgent)) {
    return { name: "Windows", kind: DEVICE_KIND.COMPUTER };
  }
  if (/CrOS/.test(userAgent)) {
    return { name: "ChromeOS", kind: DEVICE_KIND.COMPUTER };
  }
  if (/Macintosh|Mac OS X/.test(userAgent)) {
    return { name: "Mac", kind: DEVICE_KIND.COMPUTER };
  }
  if (/Linux/.test(userAgent)) {
    return { name: "Linux", kind: DEVICE_KIND.COMPUTER };
  }
  return null;
}

export function describeDevice(userAgent) {
  const value = String(userAgent ?? "");
  const browser = browserOf(value);
  const system = systemOf(value);

  if (browser && system) {
    return { name: `${browser} no ${system.name}`, kind: system.kind };
  }
  if (system) return { name: system.name, kind: system.kind };
  if (browser) return { name: browser, kind: DEVICE_KIND.COMPUTER };
  return { name: "Dispositivo desconhecido", kind: DEVICE_KIND.COMPUTER };
}
