/**
 * Typed event bus between remotes (L21 §3): `CustomEvent`s on a shared target, validated against
 * the schema of each event on both sides (docs/bus-events.md, packages/bus/bus-events.schema.json).
 * No shared state: events say what happened; the URL says where you are.
 */
export interface BusEvents {
  'katajam:rating-cast': { jamSlug: string; submissionId: string };
  'katajam:submission-saved': { jamSlug: string; submissionId: string; version: number };
  'katajam:team-changed': { jamSlug: string; teamId: string | null };
}

export type BusEventName = keyof BusEvents;

const ID = /^[A-Za-z0-9_-]{1,64}$/;
// The contract's Slug (vendor/katajam-spec/schemas/common.schema.json).
const SLUG = /^[a-z0-9][a-z0-9-]{2,63}$/;

/** Validators, kept equal to bus-events.schema.json by a unit test. */
export const VALIDATORS: { [K in BusEventName]: (d: unknown) => d is BusEvents[K] } = {
  'katajam:rating-cast': (d): d is BusEvents['katajam:rating-cast'] => {
    const o = d as Record<string, unknown> | null;
    return keysAre(o, ['jamSlug', 'submissionId']) && isSlug(o.jamSlug) && isId(o.submissionId);
  },
  'katajam:submission-saved': (d): d is BusEvents['katajam:submission-saved'] => {
    const o = d as Record<string, unknown> | null;
    return (
      keysAre(o, ['jamSlug', 'submissionId', 'version']) &&
      isSlug(o.jamSlug) &&
      isId(o.submissionId) &&
      Number.isInteger(o.version) &&
      (o.version as number) >= 1
    );
  },
  'katajam:team-changed': (d): d is BusEvents['katajam:team-changed'] => {
    const o = d as Record<string, unknown> | null;
    return (
      keysAre(o, ['jamSlug', 'teamId']) &&
      isSlug(o.jamSlug) &&
      (o.teamId === null || isId(o.teamId))
    );
  },
};

function keysAre(o: Record<string, unknown> | null, keys: string[]): o is Record<string, unknown> {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return false;
  const k = Object.keys(o).sort();
  return k.length === keys.length && [...keys].sort().every((x, i) => x === k[i]);
}
const isId = (v: unknown): v is string => typeof v === 'string' && ID.test(v);
const isSlug = (v: unknown): v is string => typeof v === 'string' && SLUG.test(v);

export interface Bus {
  emit<K extends BusEventName>(type: K, detail: BusEvents[K]): void;
  on<K extends BusEventName>(type: K, handler: (detail: BusEvents[K]) => void): () => void;
}

/** A bus on an EventTarget (the shell passes one; tests pass their own). */
export function createBus(
  target: EventTarget = new EventTarget(),
  onInvalid?: (type: string) => void,
): Bus {
  return {
    emit(type, detail) {
      if (!VALIDATORS[type](detail)) throw new TypeError(`bus: invalid ${type} event`);
      target.dispatchEvent(new CustomEvent(type, { detail }));
    },
    on(type, handler) {
      const listener = (ev: Event) => {
        const detail = (ev as CustomEvent<unknown>).detail;
        // A remote of another version may send a malformed event: drop it, never crash.
        if (VALIDATORS[type](detail)) handler(detail);
        else onInvalid?.(type);
      };
      target.addEventListener(type, listener);
      return () => {
        target.removeEventListener(type, listener);
      };
    },
  };
}
