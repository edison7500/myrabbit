import type { RealtimeSession } from '@/api/rybbit/realtime';

type SessionSource = {
  connectionId?: string | null;
  serverUrl: string | null;
  siteId?: string;
};

let lastOpened: { source: SessionSource; session: RealtimeSession } | undefined;

export function rememberRealtimeSession(source: SessionSource, session: RealtimeSession) {
  lastOpened = { source, session };
}

export function getRealtimeSessionSeed(source: SessionSource, sessionId?: string): RealtimeSession | undefined {
  if (lastOpened && lastOpened.session.session_id === sessionId &&
    lastOpened.source.connectionId === source.connectionId &&
    lastOpened.source.serverUrl === source.serverUrl &&
    lastOpened.source.siteId === source.siteId) {
    return lastOpened.session;
  }
}
