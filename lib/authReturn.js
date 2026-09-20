export function safeReturnPath(value) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u0020]/.test(value)) return "/";
  return value;
}

export function signInHref(destination) {
  return `/sign-in?redirect_url=${encodeURIComponent(safeReturnPath(destination))}`;
}
