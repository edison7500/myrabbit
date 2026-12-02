const listeners = new Set<() => void>();
let revision = 0;

export function subscribeAiReportConfig(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getAiReportConfigRevision(): number {
  return revision;
}

export function notifyAiReportConfigChanged(): void {
  revision += 1;
  for (const listener of listeners) listener();
}
