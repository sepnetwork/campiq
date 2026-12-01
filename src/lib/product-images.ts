export function isAmazonProductImage(url: URL) {
  return /(^|\.)(?:media-amazon\.com|ssl-images-amazon\.com|images-amazon\.com)$/i.test(url.hostname) &&
    /^\/images\/I\//.test(url.pathname);
}

export function largerProductImage(image: string) {
  const url = URL.canParse(image) ? new URL(image) : null;
  if (!url || !isAmazonProductImage(url)) return image;
  const path = url.pathname.replace(/\._(?:AC_)?(?:US|SS)\d+_\.(?=jpe?g$|png$|webp$)/i, ".");
  if (path === url.pathname) return image;
  url.pathname = path;
  return url.href;
}

function imageIdentity(raw: string) {
  if (!URL.canParse(raw)) return null;
  const url = new URL(raw);
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const amazonAsset = isAmazonProductImage(url) && url.pathname.match(/^\/images\/I\/([^./]+)/)?.[1];
  if (amazonAsset) {
    const sizes = [...url.pathname.matchAll(/(?:SL|SX|SY|SS|US|UL|UX|UY)(\d+)/gi)].map((match) => Number(match[1]));
    return { key: "amazon:" + amazonAsset, size: sizes.length ? Math.max(...sizes) : Infinity };
  }

  let size = 0;
  for (const [key, value] of url.searchParams) {
    if (/^(?:width|height|w|h|sw|sh|wid|hei)$/i.test(key)) size = Math.max(size, Number(value) || 0);
  }
  for (const key of ["width", "height", "w", "h", "sw", "sh", "wid", "hei", "quality", "q", "format", "fm", "fit", "dpr"]) {
    url.searchParams.delete(key);
  }
  if (url.hostname.endsWith(".shopify.com") || /\/cdn\/shop\//.test(url.pathname)) {
    url.searchParams.delete("v");
    url.pathname = url.pathname.replace(/_(\d+x\d*|x\d+|pico|icon|thumb|small|compact|medium|large|grande|master)(?:@\dx)?(?=\.[^.]+$)/i,
      (_, dimensions: string) => {
        size = Math.max(size, ...dimensions.split("x").map((part) => Number(part) || 0), 1);
        return "";
      });
    const storeCdnPath = url.pathname.match(/^\/cdn\/shop\/files\/(.+)$/)?.[1];
    if (storeCdnPath) return { key: url.hostname.replace(/^www\./, "") + ":" + storeCdnPath, size: size || Infinity };
  }
  if (/(^|\.)nooncdn\.com$/i.test(url.hostname)) {
    url.pathname = url.pathname.replace(/^\/(?:[a-z]_[^/,]+,)*[a-z]_[^/]+(?=\/)/i, (transform) => {
      size = Math.max(size, ...[...transform.matchAll(/(?:^|[,/])[wh]_(\d+)/g)].map((match) => Number(match[1])), 1);
      return "";
    });
  }
  url.hash = "";
  url.searchParams.sort();
  return { key: url.href, size: size || Infinity };
}

export function uniqueProductImages(images: string[], thumbnails?: Record<string, string>) {
  const thumbnailKeys = new Set(Object.entries(thumbnails ?? {}).flatMap(([original, thumbnail]) => {
    const thumbKey = imageIdentity(thumbnail)?.key;
    return thumbKey && thumbKey !== imageIdentity(original)?.key ? [thumbKey] : [];
  }));
  const unique = new Map<string, { url: string; size: number }>();
  const hasSourceImage = images.some((image) => URL.canParse(image) && !/(^|\.)gstatic\.com$/i.test(new URL(image).hostname));
  for (const image of images) {
    const identity = imageIdentity(image);
    if (!identity || thumbnailKeys.has(identity.key) || (hasSourceImage && /(^|\/)encrypted-tbn\d*\.gstatic\.com\//i.test(image))) continue;
    const previous = unique.get(identity.key);
    if (!previous || previous.size < identity.size) unique.set(identity.key, { url: image, size: identity.size });
  }
  return [...unique.values()].map(({ url }) => url);
}
