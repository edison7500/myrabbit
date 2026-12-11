const base64Alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const maxFaviconBytes = 1024 * 1024;

export function faviconHostname(value: string): string | null {
  const source = value.trim();
  if (!source || /[\\\u0000-\u001f\u007f]/u.test(source)) return null;
  try {
    const url = new URL(source.startsWith('//') ? `https:${source}`
      : /^[a-z][a-z\d+.-]*:\/\//iu.test(source) ? source : `https://${source}`);
    if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password) return null;
    const host = url.hostname.replace(/\.$/u, '');
    if (host.length > 253 || !/^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+(?:[a-z]{2,63}|xn--[a-z\d-]{1,59})$/u.test(host)
      || /\.(?:localhost|local|internal|lan|onion|example|invalid|test|arpa)$/u.test(host)) return null;
    return host;
  } catch {
    return null;
  }
}

export function duckDuckGoFaviconUrl(value: string): string | null {
  const host = faviconHostname(value);
  return host ? `https://icons.duckduckgo.com/ip3/${encodeURIComponent(host)}.ico` : null;
}

function encodeBase64(bytes: Uint8Array) {
  // React Native does not provide the browser's btoa global on every runtime.
  let result = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index];
    const second = bytes[index + 1] ?? 0;
    const third = bytes[index + 2] ?? 0;
    result += base64Alphabet[first >> 2] + base64Alphabet[((first & 3) << 4) | (second >> 4)]
      + (index + 1 < bytes.length ? base64Alphabet[((second & 15) << 2) | (third >> 6)] : '=')
      + (index + 2 < bytes.length ? base64Alphabet[third & 63] : '=');
  }
  return result;
}

export async function getDuckDuckGoFavicon(value: string, signal: AbortSignal): Promise<string> {
  const url = duckDuckGoFaviconUrl(value);
  if (!url || signal.aborted) throw new Error('Favicon unavailable');
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener('abort', cancel);
  const timeout = setTimeout(cancel, 10000);
  try {
    const response = await fetch(url, {
      credentials: 'omit', redirect: 'error', signal: controller.signal, headers: { Accept: 'image/*' },
    });
    const contentType = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    const contentLength = Number(response.headers.get('content-length'));
    if (!response.ok || !contentType?.startsWith('image/') || contentLength > maxFaviconBytes) throw new Error('Favicon unavailable');
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (controller.signal.aborted || !bytes.length || bytes.length > maxFaviconBytes) throw new Error('Favicon unavailable');
    return encodeBase64(bytes);
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', cancel);
  }
}
