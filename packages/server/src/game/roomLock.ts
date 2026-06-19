// In-process per-key serialization via a promise chain. Errors are swallowed on
// the chain so one failure can't wedge the key.
const chains = new Map<string, Promise<unknown>>();

export function serializeLocal<T>(key: string, fn: () => Promise<T> | T): Promise<T> {
  const prev = chains.get(key) ?? Promise.resolve();
  const run = prev.catch(() => undefined).then(() => fn());
  chains.set(
    key,
    run.catch(() => undefined),
  );
  return run;
}
