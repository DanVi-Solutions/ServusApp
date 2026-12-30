const PRODUCTION_SITE_URL = "https://servus.dunotech.com.br";

function normalizeSiteUrl(rawValue) {
  try {
    const { protocol, origin } = new URL(String(rawValue ?? "").trim());
    return protocol === "https:" || protocol === "http:" ? `${origin}/` : "";
  } catch {
    return "";
  }
}

export const SITE_URL =
  normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL) ||
  `${PRODUCTION_SITE_URL}/`;
