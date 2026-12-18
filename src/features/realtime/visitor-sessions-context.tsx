import { createContext, use, useState, type PropsWithChildren } from 'react';
import type { AnalyticsQueryContext } from '@/api/rybbit/analytics-context';
import type { RealtimeVisitorTarget } from '@/api/rybbit/realtime-visitor';

export type VisitorSessionsQuery = {
  target: RealtimeVisitorTarget;
  context: AnalyticsQueryContext;
  name: string;
  total?: number | null;
};

const VisitorSessionsContext = createContext<{
  query: VisitorSessionsQuery | null;
  setQuery: (query: VisitorSessionsQuery) => void;
} | null>(null);

// Keep visitor filters in the Realtime stack, out of URLs and Dashboard state.
export function VisitorSessionsProvider({ children }: PropsWithChildren) {
  const [query, setQuery] = useState<VisitorSessionsQuery | null>(null);
  return <VisitorSessionsContext value={{ query, setQuery }}>{children}</VisitorSessionsContext>;
}

export function useVisitorSessions() {
  const value = use(VisitorSessionsContext);
  if (!value) throw new Error('VisitorSessionsProvider is required.');
  return value;
}
