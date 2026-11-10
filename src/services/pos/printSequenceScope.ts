import { storageGet, storageSet, storageKeys } from '@/services/storage';
import {
  isPrintSequenceOptIn,
  kitchenPrintSequenceMapKey,
  type PrintSequenceMode,
} from '@/utils/printSequencePolicy';

async function readMap(key: string): Promise<Record<string, number>> {
  return ((await storageGet<Record<string, number>>(key)) as Record<string, number> | null) ?? {};
}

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
