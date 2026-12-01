// Job records are append-only events. Corrections are saved as new versions so the history is retained.
export type JobEvent = { id: string; kind: string; created: string; actor: string; data: any };

export const newestFirst = (a: JobEvent, b: JobEvent) => b.created.localeCompare(a.created) || b.id.localeCompare(a.id);

/** Latest version of each record of `kind`, keyed by `data[key]`. */
export function latestBy(events: JobEvent[], kind: string, key: string) {
  const seen = new Set<string>();
  return [...events].filter(e => e.kind === kind).sort(newestFirst).filter(e => {
    const id = String(e.data?.[key] ?? '');
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

export const latestOf = (events: JobEvent[], kind: string) => [...events].filter(e => e.kind === kind).sort(newestFirst)[0];

export const today = () => new Date().toISOString().slice(0, 10);
