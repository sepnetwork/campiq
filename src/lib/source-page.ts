import { get, type RequestOptions } from "node:https";
import type { IncomingMessage } from "node:http";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { createBrotliDecompress, createGunzip } from "node:zlib";

export function publicWebUrl(raw: string, base?: string): URL | null {
  try {
    const url = new URL(raw, base);
    if (url.protocol !== "https:" || url.port || url.username || url.password ||
        isIP(url.hostname.replace(/[\[\]]/g, "")) || !url.hostname.includes(".") ||
        /\.(?:local|test|localhost|internal|onion|invalid|lan|home\.arpa)\.?$/i.test(url.hostname)) return null;
    return url;
  } catch {
    return null;
  }
}

function isPublicIpv4(address: string) {
  const [a, b, c] = address.split(".").map(Number);
  return isIP(address) === 4 && a > 0 && a < 224 && a !== 10 && a !== 127 &&
    !(a === 100 && b >= 64 && b < 128) && !(a === 169 && b === 254) &&
    !(a === 172 && b >= 16 && b <= 31) && !(a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) &&
    !(a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) &&
    !(a === 203 && b === 0 && c === 113);
}

async function requestOptions(url: URL, signal: AbortSignal): Promise<RequestOptions> {
  const addresses = await lookup(url.hostname, { family: 4, all: true });
  if (!addresses.length || addresses.some(({ address }) => !isPublicIpv4(address))) throw new Error("Non-public source address");
  return {
    signal,
    family: 4,
    agent: false,
    lookup: (_name, _options, callback) => callback(null, addresses[0].address, 4),
    headers: {
      Accept: "text/html,application/xhtml+xml",
      "Accept-Encoding": "gzip, br",
      "User-Agent": "CampiqProductCatalog/1.0",
    },
  };
}

function redirectLocation(response: IncomingMessage) {
  return [301, 302, 303, 307, 308].includes(response.statusCode ?? 0) ? response.headers.location : undefined;
}

export async function fetchSourcePage(link: string, matchesProduct: (url: URL) => boolean, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(9000);
  const deadline = signal ? AbortSignal.any([signal, timeout]) : timeout;
  let url = publicWebUrl(link);
  for (let hop = 0; hop < 4 && url; hop++) {
    const pageUrl = url;
    deadline.throwIfAborted();
    if (!matchesProduct(pageUrl)) throw new Error("Supplier redirected away from the product");
    const options = await requestOptions(pageUrl, deadline);
    const result = await new Promise<{ html?: string; location?: string }>((resolve, reject) => {
      const request = get(pageUrl, options, (response) => {
        const status = response.statusCode ?? 0;
        const location = redirectLocation(response);
        if (location) {
          response.resume();
          resolve({ location });
          return;
        }
        if (status !== 200 || !/^(?:text\/html|application\/xhtml\+xml)\b/i.test(response.headers["content-type"] ?? "")) {
          response.resume();
          reject(new Error(status !== 200 ? `Supplier HTTP ${status}` : "Source HTML unavailable"));
          return;
        }
        const encoding = response.headers["content-encoding"];
        const decoder = encoding === "gzip" ? createGunzip() : encoding === "br" ? createBrotliDecompress() : null;
        if (encoding && encoding !== "identity" && !decoder) {
          response.destroy();
          reject(new Error("Source HTML unavailable"));
          return;
        }
        const body = decoder ? response.pipe(decoder) : response;
        let size = 0;
        const buffers: Buffer[] = [];
        body.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > 6_000_000) {
            reject(new Error("Source page exceeds the size limit"));
            body.destroy();
            response.destroy();
          } else {
            buffers.push(chunk);
          }
        });
        body.on("error", (error) => { response.destroy(); reject(error); });
        if (decoder) response.on("error", (error) => { decoder.destroy(); reject(error); });
        body.on("end", () => resolve({ html: Buffer.concat(buffers).toString("utf8") }));
      });
      request.on("error", reject);
    });
    if (result.html) return { url: pageUrl.href, html: result.html };
    url = result.location ? publicWebUrl(result.location, pageUrl.href) : null;
    if (!url) throw new Error("Supplier redirected away from the product");
  }
  throw new Error("Source redirect did not resolve");
}
