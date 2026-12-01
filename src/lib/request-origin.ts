export function isSameOriginRequest(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;

  const url = new URL(request.url);
  const host = request.headers.get("host");
  // The Next.js request URL can use the internal server hostname.
  const requestOrigin = host && /^[a-z\d.\-:\[\]]+$/i.test(host)
    ? URL.parse(`${url.protocol}//${host}`)?.origin
    : host === null ? url.origin : undefined;
  if (origin === requestOrigin) return true;

  const publicUrl = URL.parse(process.env.CAMPIQ_SITE_URL?.trim() ?? "");
  return Boolean(publicUrl && (publicUrl.protocol === "https:" || publicUrl.protocol === "http:") &&
    !publicUrl.username && !publicUrl.password && origin === publicUrl.origin);
}
