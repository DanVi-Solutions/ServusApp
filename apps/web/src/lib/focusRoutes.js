export function isFocusRoute(pathname, searchParams) {
  if (!pathname) return false;
  if (pathname === "/profile" || pathname.startsWith("/profile/")) return true;
  if (pathname === "/settings" || pathname.startsWith("/settings/"))
    return true;
  if (
    pathname === "/liturgy" &&
    Boolean(searchParams?.get("programacao")) &&
    !searchParams?.has("historico")
  ) {
    return true;
  }
  return false;
}
