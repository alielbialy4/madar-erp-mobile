import type { PrintJobRecord, PrintJobStatus, PrintJobType } from '@/types/printing';
import { storageGetArray, storageKeys, storageSet } from '@/services/storage';
import { createUuid } from '@/utils/uuid';
import { assertCanManagePrinterProfiles, assertPrinterBranchAccess, assertPrinterBranchContextUnchanged, assertPrinterExecutionBranch, assertPrinterOwnerUnchanged, getCurrentPrinterBranchContext, getCurrentPrinterOwner, isJobOwnedByCurrentScope, printJobsStorageKey, type PrinterOwner } from './printerScope';
import { getPrinterProfile } from './printerProfiles';
import { getLegacyPrinterRecoveryClaims, saveLegacyPrinterRecoveryClaims, withLegacyPrinterRecoveryLock } from './legacyPrinterRecovery';
import {
  shouldRecoverPrintingJob, STALE_PRINTING_JOB_MS, STALE_PRINTING_JOB_MESSAGE,
} from '@/services/printing/printQueueRecovery';

export { shouldRecoverPrintingJob, STALE_PRINTING_JOB_MS, STALE_PRINTING_JOB_MESSAGE };

export type LegacyPrintJobSummary = Pick<PrintJobRecord, 'id' | 'type' | 'status' | 'created_at' | 'printer_profile_id'>;

function isPrintJobRecord(item: unknown): item is PrintJobRecord {
  if (item == null || typeof item !== 'object') return false;
  const job = item as PrintJobRecord;
  return typeof job.id === 'string' && ['receipt', 'kitchen', 'refund', 'shift_summary'].includes(job.type) &&
    ['pending', 'printing', 'printed', 'failed', 'cancelled'].includes(job.status);
}

let jobsCacheKey: string | null = null;
let jobsCache: PrintJobRecord[] | null = null;

export function invalidatePrintJobsCache(): void {
  jobsCacheKey = null;
  jobsCache = null;
}

async function filterJobsForCurrentBranch(jobs: PrintJobRecord[]): Promise<PrintJobRecord[]> {
  const visible: PrintJobRecord[] = [];
  for (const job of jobs) {
    try {
      if (job.branch_context_global_view !== undefined) {
        await assertPrinterBranchContextUnchanged({
          branch_id: job.branch_context_id ?? null,
          global_view: job.branch_context_global_view,
        });
      }
      await assertPrinterExecutionBranch(job.branch_id);
      visible.push(job);
    } catch { /* Keep a job persisted but hide it outside the active authorized branch. */ }
  }
  return visible;
}

async function ensureJobsLoaded(owner?: PrinterOwner | null): Promise<PrintJobRecord[]> {
  const currentOwner = owner === undefined ? await getCurrentPrinterOwner() : owner;
  if (!currentOwner) return [];
  const key = printJobsStorageKey(currentOwner);
  if (jobsCacheKey === key && jobsCache) return filterJobsForCurrentBranch(jobsCache);
  const rows = (await storageGetArray(key, isPrintJobRecord)).filter((job) => isJobOwnedByCurrentScope(job, currentOwner));
  try { await assertPrinterOwnerUnchanged(currentOwner); } catch { return []; }
  jobsCache = rows;
  jobsCacheKey = key;
  return filterJobsForCurrentBranch(rows);
}

async function persist(jobs: PrintJobRecord[], owner: PrinterOwner): Promise<void> {
  await assertPrinterOwnerUnchanged(owner);
  const owned = jobs.map((job) => ({
    ...job,
    owner: { tenant_slug: owner.tenant_slug, device_id: owner.device_id, user_id: owner.user_id },
  }));
  const key = printJobsStorageKey(owner);
  const visibleIds = new Set(owned.map((job) => job.id));
  const oldRows = (await storageGetArray(key, isPrintJobRecord)).filter((job) =>
    isJobOwnedByCurrentScope(job, owner) && !visibleIds.has(job.id),
  );
  const persisted = [...owned, ...oldRows];
  await storageSet(key, persisted);
  jobsCacheKey = key;
  jobsCache = persisted;
}

export async function getPrintJobs(): Promise<PrintJobRecord[]> {
  return [...(await ensureJobsLoaded())];
}

/** Sanitized legacy rows stay quarantined until a manager explicitly claims them. */
export async function getLegacyPrintJobSummaries(confirmedTenantOwnership: boolean): Promise<LegacyPrintJobSummary[]> {
  if (!confirmedTenantOwnership) throw new Error('أكّد ملكية هذه المهام قبل مراجعتها.');
  const owner = await assertCanManagePrinterProfiles();
  const claims = await getLegacyPrinterRecoveryClaims();
  const scoped = await storageGetArray(printJobsStorageKey(owner), isPrintJobRecord);
  const scopedIds = new Set(scoped.filter((job) => isJobOwnedByCurrentScope(job, owner)).map((job) => job.id));
  const legacy = await storageGetArray(storageKeys.printJobsQueue, isPrintJobRecord);
  await assertPrinterOwnerUnchanged(owner);
  return legacy.filter((job) => {
    if (job.owner || scopedIds.has(job.id)) return false;
    const claim = claims.jobs[job.id];
    return !claim || (
      claim.tenant_slug === owner.tenant_slug && claim.device_id === owner.device_id && claim.user_id === owner.user_id
    );
  }).map(({ id, type, status, created_at, printer_profile_id }) => ({ id, type, status, created_at, printer_profile_id }));
}

/** Copy selected legacy jobs into this employee's queue as failed; never replay them during recovery. */
export async function claimLegacyPrintJobs(ids: string[], branchId: string, confirmedTenantOwnership: boolean): Promise<{ claimed: number; skipped: number }> {
  if (!confirmedTenantOwnership) throw new Error('أكّد ملكية هذه المهام قبل استعادتها.');
  return withLegacyPrinterRecoveryLock(async () => {
    const owner = await assertCanManagePrinterProfiles();
    const branchContext = await getCurrentPrinterBranchContext();
    if (branchContext.global_view || branchContext.branch_id !== branchId) {
      throw new Error('اختر الفرع المطلوب قبل استعادة مهام الطباعة القديمة.');
    }
    await assertPrinterBranchAccess(branchId);
    const legacy = await storageGetArray(storageKeys.printJobsQueue, isPrintJobRecord);
    const claims = await getLegacyPrinterRecoveryClaims();
    const key = printJobsStorageKey(owner);
    const current = (await storageGetArray(key, isPrintJobRecord)).filter((job) => isJobOwnedByCurrentScope(job, owner));
    const currentIds = new Set(current.map((job) => job.id));
    const selected = new Set(ids);
    const candidateById = new Map<string, PrintJobRecord>();
    for (const job of legacy) if (!job.owner && selected.has(job.id) && !currentIds.has(job.id) && !candidateById.has(job.id)) candidateById.set(job.id, job);
    const candidates = [...candidateById.values()];
    const available: PrintJobRecord[] = [];
    for (const job of candidates) {
      const previous = claims.jobs[job.id];
      if (previous && (previous.tenant_slug !== owner.tenant_slug || previous.device_id !== owner.device_id || previous.user_id !== owner.user_id)) continue;
      const profile = await getPrinterProfile(job.printer_profile_id);
      if (!profile || (profile.branch_id && profile.branch_id !== branchId)) continue;
      available.push(job);
    }
    for (const job of available) claims.jobs[job.id] = owner;
    if (available.length) await saveLegacyPrinterRecoveryClaims(claims);
    const recovered = available.map((job) => ({
      ...job,
      branch_id: branchId,
      branch_context_id: branchContext.branch_id,
      branch_context_global_view: branchContext.global_view,
      status: job.status === 'printed' || job.status === 'cancelled' ? job.status : 'failed',
      error_message: job.status === 'printed' || job.status === 'cancelled'
        ? job.error_message
        : 'Legacy job recovered. Verify previous output before any retry.',
      owner: { tenant_slug: owner.tenant_slug, device_id: owner.device_id, user_id: owner.user_id },
    } satisfies PrintJobRecord));
    await assertPrinterOwnerUnchanged(owner);
    await assertPrinterBranchContextUnchanged(branchContext);
    if (recovered.length) {
      await storageSet(key, [...recovered, ...current]);
      invalidatePrintJobsCache();
    }
    return { claimed: recovered.length, skipped: ids.length - recovered.length };
  });
}

export async function enqueuePrintJob(input: {
  type: PrintJobType;
  printer_profile_id: string;
  payload_snapshot: Record<string, unknown>;
  local_order_id?: string | null;
  server_sale_id?: number | null;
  branch_id?: string | null;
  branch_context_id?: string | null;
  branch_context_global_view?: boolean;
}): Promise<PrintJobRecord> {
  const owner = await getCurrentPrinterOwner();
  if (!owner) throw new Error('سجّل الدخول قبل إنشاء مهمة طباعة.');
  const jobs = await ensureJobsLoaded(owner);
  const branchContext = await getCurrentPrinterBranchContext();
  const expectedBranchContext = input.branch_context_global_view === undefined
    ? branchContext
    : { branch_id: input.branch_context_id ?? null, global_view: input.branch_context_global_view };
  const branchId = input.branch_id !== undefined ? input.branch_id : branchContext.branch_id;
  await assertPrinterBranchAccess(branchId);
  await assertPrinterBranchContextUnchanged(expectedBranchContext);
  const job: PrintJobRecord = {
    id: createUuid(),
    local_order_id: input.local_order_id ?? null,
    server_sale_id: input.server_sale_id ?? null,
    branch_id: branchId ?? null,
    branch_context_id: expectedBranchContext.branch_id,
    branch_context_global_view: expectedBranchContext.global_view,
    type: input.type,
    printer_profile_id: input.printer_profile_id,
    payload_snapshot: input.payload_snapshot,
    status: 'pending',
    attempts: 0,
    created_at: new Date().toISOString(),
    owner: { tenant_slug: owner.tenant_slug, device_id: owner.device_id, user_id: owner.user_id },
  };
  await persist([job, ...jobs], owner);
  return job;
}

export async function updatePrintJob(id: string, patch: Partial<PrintJobRecord>): Promise<PrintJobRecord | null> {
  const owner = await getCurrentPrinterOwner();
  if (!owner) return null;
  const jobs = await ensureJobsLoaded(owner);
  let updated: PrintJobRecord | null = null;
  const next = jobs.map((job) => {
    if (job.id !== id) return job;
    updated = { ...job, ...patch, owner: job.owner };
    return updated;
  });
  if (updated) await persist(next, owner);
  return updated;
}

export async function setPrintJobStatus(id: string, status: PrintJobStatus, error?: string | null): Promise<PrintJobRecord | null> {
  const patch: Partial<PrintJobRecord> = { status, error_message: error ?? null };
  if (status === 'printed') patch.printed_at = new Date().toISOString();
  if (status === 'printing') patch.printing_at = new Date().toISOString();
  return updatePrintJob(id, patch);
}

/** Failed jobs may have reached the printer. Re-enabling one requires an explicit UI confirmation. */
export async function retryPrintJob(id: string, userConfirmedPossibleDuplicate = false): Promise<void> {
  const jobs = await getPrintJobs();
  const job = jobs.find((row) => row.id === id);
  if (!job || job.status !== 'failed') throw new Error('مهمة الطباعة غير متاحة لإعادة المحاولة.');
  if (!userConfirmedPossibleDuplicate) throw new Error('أكّد أولاً أن إعادة الطباعة قد تنتج نسخة مكررة.');
  if (job.branch_context_global_view !== undefined) {
    await assertPrinterBranchContextUnchanged({
      branch_id: job.branch_context_id ?? null,
      global_view: job.branch_context_global_view,
    });
  }
  await assertPrinterExecutionBranch(job.branch_id);
  await updatePrintJob(id, { status: 'pending', error_message: null });
}

export async function cancelPrintJob(id: string): Promise<void> {
  await updatePrintJob(id, { status: 'cancelled' });
}

export function countPrintJobs(jobs: PrintJobRecord[]) {
  return {
    pending: jobs.filter((j) => j.status === 'pending' || j.status === 'printing').length,
    failed: jobs.filter((j) => j.status === 'failed').length,
    printed: jobs.filter((j) => j.status === 'printed').length,
  };
}

export async function getPendingPrintJobs(): Promise<PrintJobRecord[]> {
  return (await ensureJobsLoaded()).filter((job) => job.status === 'pending');
}

/** Stale in-flight outcomes become failed and require a person to decide whether to reprint. */
export async function recoverStalePrintJobs(maxAgeMs = STALE_PRINTING_JOB_MS): Promise<number> {
  const owner = await getCurrentPrinterOwner();
  if (!owner) return 0;
  const jobs = await ensureJobsLoaded(owner);
  const now = Date.now();
  let recovered = 0;
  const next = jobs.map((job) => {
    if (!shouldRecoverPrintingJob(job, now, maxAgeMs)) return job;
    recovered += 1;
    return { ...job, status: 'failed' as PrintJobStatus, error_message: STALE_PRINTING_JOB_MESSAGE };
  });
  if (recovered > 0) await persist(next, owner);
  return recovered;
}
