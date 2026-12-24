/** Tiny typed event emitter. `on` returns the unsubscribe function. */
export class Emitter<Events extends object> {
  private readonly handlers = new Map<keyof Events, Set<(payload: never) => void>>();

  /** `first`: hear it before everybody who is listening already. */
  on<K extends keyof Events>(type: K, handler: (payload: Events[K]) => void, first = false): () => void {
    let set = this.handlers.get(type);
    if (!set) this.handlers.set(type, (set = new Set()));
    // The same set, put in a new order: whoever unsubscribes later still holds this one.
    const others = first ? [...set] : [];
    if (first) set.clear();
    set.add(handler as (payload: never) => void);
    for (const other of others) set.add(other);
    return () => set.delete(handler as (payload: never) => void);
  }

  emit<K extends keyof Events>(type: K, payload: Events[K]): void {
    const set = this.handlers.get(type);
    if (set) for (const handler of [...set]) (handler as (payload: Events[K]) => void)(payload);
  }

  clear(): void {
    this.handlers.clear();
  }
}
