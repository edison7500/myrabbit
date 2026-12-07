export const CLOUD_URL = 'https://app.rybbit.io';
export type HostingMode = 'cloud' | 'self-host';
export type ConnectionConfig = { mode: HostingMode; baseUrl: string; apiKey: string };
export type ConnectionProfile = Omit<ConnectionConfig, 'apiKey'> & { connectionId: string };
export type SavedConnection = ConnectionProfile & { apiKey: string };
export type ConnectionProfiles = {
  connections: ConnectionProfile[];
  activeConnectionId: string | null;
  legacyConnectionId: string | null;
};

export function connectionProfile(config: Omit<ConnectionConfig, 'apiKey'>, connectionId: string): ConnectionProfile {
  const { mode, baseUrl } = config;
  return { connectionId, mode, baseUrl: mode === 'cloud' ? CLOUD_URL : normalizeServerUrl(baseUrl) };
}

export function createConnectionId(): string {
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    // This local identifier separates saved connections and is not an authentication secret.
    for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export function normalizeServerUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error('Enter a valid URL, including https:// or http://.');
  }
  if (!['https:', 'http:'].includes(url.protocol) || !url.hostname || url.username || url.password || url.search || url.hash) {
    throw new Error('Use an HTTP or HTTPS server URL without credentials, a query, or a fragment.');
  }
  return url.toString().replace(/\/+$/, '');
}

