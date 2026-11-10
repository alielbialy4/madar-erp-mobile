import { storageGet, storageSet, storageKeys } from '@/services/storage';
import {
  computeNextPrintSequence,
  isPrintSequenceOptIn,
  kitchenPrintSequenceMapKey,
  type PrintSequenceMode,
} from '@/utils/printSequencePolicy';

async function readMap(key: string): Promise<Record<string, number>> {
  return ((await storageGet<Record<string, number>>(key)) as Record<string, number> | null) ?? {};
}

function parseMaxCap(maxCapRaw: string): number | null {
  const trimmed = maxCapRaw.trim();
  if (trimmed === '') return null;
  const n = parseInt(trimmed, 10);
  return Number.isFinite(n) && n >= 1 ? n : null;
}

export { computeNextPrintSequence };

/** Ensure a local kitchen print-sequence counter exists for the scope (web ensurePrintSequenceScope). */
export async function ensurePrintSequenceScope(
  scopeKey: string,
  start: number,
  last?: number | null,
): Promise<void> {
  if (!scopeKey) return;
  const map = await readMap(storageKeys.posPrintSequenceByScope);
  if (map[scopeKey] == null) {
    map[scopeKey] = last != null && last >= 0 ? last : start - 1;
    await storageSet(storageKeys.posPrintSequenceByScope, map);
  }
  const startMap = await readMap(storageKeys.posPrintSequenceStartByScope);
  if (startMap[scopeKey] == null && start >= 1) {
    startMap[scopeKey] = start;
    await storageSet(storageKeys.posPrintSequenceStartByScope, startMap);
  }
}

export async function resetPrintSequenceScope(scopeKey: string, start: number): Promise<void> {
  if (!scopeKey) return;
  const map = await readMap(storageKeys.posPrintSequenceByScope);
  map[scopeKey] = start - 1;
  await storageSet(storageKeys.posPrintSequenceByScope, map);
  const startMap = await readMap(storageKeys.posPrintSequenceStartByScope);
  startMap[scopeKey] = start;
  await storageSet(storageKeys.posPrintSequenceStartByScope, startMap);
}

/**
 * Allocate the next local print sequence for a branch/scope (web allocateNextPrintSequence).
 * Persists the counter so offline kitchen tickets and sale payloads share stable numbering.
 */
export async function allocateNextPrintSequence(
  branchId: string,
  maxCapRaw: string,
  options?: { scopeKey?: string; start?: number },
): Promise<number> {
  const mapKey = options?.scopeKey ?? branchId;
  const maxCap = parseMaxCap(maxCapRaw);
  const map = await readMap(storageKeys.posPrintSequenceByScope);
  const startMap = await readMap(storageKeys.posPrintSequenceStartByScope);
  const start =
    options?.start != null && options.start >= 1
      ? options.start
      : startMap[mapKey] != null && startMap[mapKey] >= 1
        ? startMap[mapKey]
        : null;
  const last = map[mapKey] ?? (start != null ? start - 1 : 0);
  const next = computeNextPrintSequence(last, maxCap, start);
  map[mapKey] = next;
  await storageSet(storageKeys.posPrintSequenceByScope, map);
  return next;
}

/** Advance local counter to match server-authoritative sequence (web syncPrintSequenceScope). */
export async function syncPrintSequenceScope(scopeKey: string, seq: number): Promise<void> {
  if (!scopeKey || seq < 1) return;
  const map = await readMap(storageKeys.posPrintSequenceByScope);
  map[scopeKey] = seq;
  await storageSet(storageKeys.posPrintSequenceByScope, map);
}

/** Seed local kitchen print sequence after register open/resume (web seedLocalKitchenPrintSequence). */
export async function seedLocalKitchenPrintSequence(opts: {
  branchId: string;
  registerId: string;
  mode: PrintSequenceMode;
  start?: number | null;
  last?: number | null;
  reset?: boolean;
}): Promise<void> {
  if (!opts.branchId || !isPrintSequenceOptIn(opts.mode)) return;
  const key = kitchenPrintSequenceMapKey(opts.branchId, opts.mode, { registerId: opts.registerId });
  const start = opts.start != null && opts.start >= 1 ? opts.start : 1;
  if (opts.reset) {
    await resetPrintSequenceScope(key, start);
    return;
  }
  await ensurePrintSequenceScope(key, start, opts.last);
}
