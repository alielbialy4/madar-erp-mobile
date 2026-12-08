/** Run: npm exec tsx src/services/printing/printQueue.spec.ts */
import assert from 'node:assert/strict';
import path from 'node:path';
import Module from 'node:module';

const root = path.resolve(__dirname, '..', '..', '..');
const storageIndexPath = path.join(root, 'services/storage/index.ts');
const storageAsyncPath = path.join(root, 'services/storage/async.ts');
const storageKeysPath = path.join(root, 'services/storage/keys.ts');
const uuidPath = path.join(root, 'utils/uuid.ts');
const recoveryPath = path.join(__dirname, 'printQueueRecovery.ts');
type Owner = { tenant_slug: string; device_id: string; user_id: number };
type BranchContext = { branch_id: string | null; global_view: boolean; accessible_branch_ids: string[] };
type BranchContextSnapshot = Pick<BranchContext, 'branch_id' | 'global_view'>;

function setup() {
  const kv: Record<string, string> = {};
  const state: { owner: Owner | null; branch: BranchContext } = {
    owner: { tenant_slug: 'tenant-a', device_id: 'device-1', user_id: 7 },
    branch: { branch_id: 'branch-1', global_view: false, accessible_branch_ids: ['branch-1', 'branch-2'] },
  };
  let failNextWrite: string | null = null;
  const key = (owner: Owner) => `madar.print.jobs.v3.${owner.tenant_slug}.${owner.device_id}.${owner.user_id}`;
  const storageKeys = { printJobsQueue: 'madar.print.jobs', printerRecoveryClaims: 'madar.print.recovery_claims.v1' };
  const storageGet = async <T>(name: string): Promise<T | null> => name in kv ? JSON.parse(kv[name]) as T : null;
  const storageGetArray = async <T>(name: string, valid: (item: unknown) => item is T): Promise<T[]> => {
    if (!(name in kv)) return [];
    const raw = JSON.parse(kv[name]) as unknown;
    return Array.isArray(raw) ? raw.filter(valid) : [];
  };
  const storageSet = async (name: string, value: unknown) => {
    if (failNextWrite === name) { failNextWrite = null; throw new Error('simulated interrupted storage write'); }
    kv[name] = JSON.stringify(value);
  };
  const profiles = new Map<string, { id: string; branch_id: string | null }>();
  const storage = { kv, state, key, storageKeys, storageGet, storageGetArray, storageSet, profiles, setFailNextWrite: (name: string) => { failNextWrite = name; } };
  const require = Module.createRequire(import.meta.url);
  for (const modulePath of [storageIndexPath, storageAsyncPath, storageKeysPath, uuidPath, recoveryPath, path.join(__dirname, 'legacyPrinterRecovery.ts')]) delete require.cache[modulePath];
  const originalLoad = (Module as unknown as { _load: (request: string, parent: Module, isMain: boolean) => unknown })._load;
  (Module as unknown as { _load: typeof originalLoad })._load = function (request: string, parent: Module | undefined, isMain: boolean) {
    if ([storageIndexPath, storageAsyncPath, '@/services/storage', '@/services/storage/async', '@/services/storage/index'].includes(request)) {
      return { storageGet, storageGetArray, storageSet, storageKeys };
    }
    if (request === storageKeysPath || request === '@/services/storage/keys') return { storageKeys };
    if (request === uuidPath || request === '@/utils/uuid') { let count = 0; return { createUuid: () => `job-${++count}` }; }
    if (request === './printerScope') return {
      getCurrentPrinterOwner: async () => storage.state.owner,
      getCurrentPrinterBranchContext: async () => storage.state.branch,
      assertCanManagePrinterProfiles: async () => {
        if (!storage.state.owner) throw new Error('permission denied');
        return storage.state.owner;
      },
      assertPrinterBranchAccess: async (branchId: string | null | undefined) => {
        if (branchId && !storage.state.branch.accessible_branch_ids.includes(branchId)) throw new Error('branch denied');
      },
      assertPrinterBranchContextUnchanged: async (expected: BranchContextSnapshot) => {
        if (expected.branch_id !== storage.state.branch.branch_id || expected.global_view !== storage.state.branch.global_view) throw new Error('branch changed');
      },
      assertPrinterExecutionBranch: async (branchId: string | null | undefined) => {
        if (branchId && !storage.state.branch.accessible_branch_ids.includes(branchId)) throw new Error('branch denied');
        if (branchId && !storage.state.branch.global_view && branchId !== storage.state.branch.branch_id) throw new Error('change branch before retry');
      },
      isJobOwnedByCurrentScope: (job: { owner?: Owner }, owner: Owner) => job.owner?.tenant_slug === owner.tenant_slug && job.owner.device_id === owner.device_id && job.owner.user_id === owner.user_id,
      printJobsStorageKey: key,
      assertPrinterOwnerUnchanged: async (expected: Owner) => {
        if (JSON.stringify(expected) !== JSON.stringify(storage.state.owner)) throw new Error('owner changed');
      },
    };
    if (request === './printerProfiles') return {
      getPrinterProfile: async (id: string) => storage.profiles.get(id) ?? null,
    };
    if (request === '@/services/printing/printQueueRecovery' || request === recoveryPath) return {
      shouldRecoverPrintingJob: (job: { status: string; printing_at?: string; created_at: string }, now: number, max: number) =>
        job.status === 'printing' && now - Date.parse(job.printing_at ?? job.created_at) >= max,
      STALE_PRINTING_JOB_MS: 120000,
      STALE_PRINTING_JOB_MESSAGE: 'uncertain delivery; inspect paper before retry',
    };
    return originalLoad.call(this, request, parent as Module, isMain);
  };
  const restore = () => { (Module as unknown as { _load: unknown })._load = originalLoad; };
  try {
    delete require.cache[path.join(__dirname, 'printQueue.ts')];
    return { queue: require('./printQueue'), storage, restore };
  } catch (error) { restore(); throw error; }
}

async function main() {
  const { queue, storage, restore } = setup();
  try {
    const snapshot = { total: 19.5, customer: 'fixture', items: [{ id: 1, quantity: 2 }] };
    const created = await queue.enqueuePrintJob({ type: 'receipt', printer_profile_id: 'p-1', payload_snapshot: snapshot, server_sale_id: 99 });
    assert.deepEqual(created.owner, { tenant_slug: 'tenant-a', device_id: 'device-1', user_id: 7 });
    assert.equal(created.branch_id, 'branch-1', 'job keeps the branch active when it was queued');
    assert.equal(created.branch_context_id, 'branch-1', 'job snapshots branch context for delayed execution');
    assert.equal(created.branch_context_global_view, false);
    assert.deepEqual((await queue.getPrintJobs())[0].payload_snapshot, snapshot);
    await queue.setPrintJobStatus(created.id, 'failed', 'connection ended');
    await assert.rejects(() => queue.retryPrintJob(created.id), /مكررة/);
    await queue.retryPrintJob(created.id, true);
    const retried = (await queue.getPrintJobs())[0];
    assert.equal(retried.status, 'pending');
    assert.deepEqual(retried.payload_snapshot, snapshot, 'retry keeps historical payload snapshot');
    assert.equal(retried.server_sale_id, 99, 'retry changes no financial transaction identity');

    await queue.setPrintJobStatus(created.id, 'failed', 'uncertain delivery');
    storage.state.branch.branch_id = 'branch-2';
    assert.equal((await queue.getPrintJobs()).length, 0, 'jobs from another active branch are hidden until that branch is selected');
    await assert.rejects(() => queue.retryPrintJob(created.id, true), /غير متاحة/);
    const scopedKeyWhileHidden = storage.key(storage.state.owner as Owner);
    assert.equal((JSON.parse(storage.kv[scopedKeyWhileHidden]) as Record<string, unknown>[])[0].status, 'failed', 'wrong-branch retry leaves persisted job quarantined');
    await assert.rejects(() => queue.retryPrintJob(created.id, true), /غير متاحة/);
    storage.state.branch.branch_id = 'branch-1';
    storage.state.branch.accessible_branch_ids = ['branch-2'];
    assert.equal((await queue.getPrintJobs()).length, 0, 'branch-unavailable job is hidden but not deleted');
    storage.state.branch.accessible_branch_ids = ['branch-1', 'branch-2'];
    assert.equal((await queue.getPrintJobs()).length, 1, 'authorized branch can still recover the stored job');

    const legacyJob = {
      id: 'legacy-job', type: 'receipt', status: 'pending', printer_profile_id: 'legacy-printer',
      payload_snapshot: { customer_name: 'private fixture', total: 45.5 }, attempts: 0,
      created_at: new Date().toISOString(),
    };
    await storage.storageSet(storage.storageKeys.printJobsQueue, [legacyJob]);
    storage.profiles.set('legacy-printer', { id: 'legacy-printer', branch_id: 'branch-1' });
    await assert.rejects(() => queue.getLegacyPrintJobSummaries(false), /أكّد/);
    const summaries = await queue.getLegacyPrintJobSummaries(true);
    assert.equal(summaries.length, 1);
    assert.equal('payload_snapshot' in summaries[0], false, 'legacy recovery list never exposes receipt payloads');
    await assert.rejects(() => queue.claimLegacyPrintJobs(['legacy-job'], 'branch-1', false), /أكّد/);
    storage.setFailNextWrite(storage.key(storage.state.owner as Owner));
    await assert.rejects(() => queue.claimLegacyPrintJobs(['legacy-job'], 'branch-1', true), /interrupted/);
    assert.equal((await queue.getLegacyPrintJobSummaries(true)).length, 1, 'same-owner interrupted job migration remains resumable');
    assert.deepEqual(await queue.claimLegacyPrintJobs(['legacy-job'], 'branch-1', true), { claimed: 1, skipped: 0 });
    const recovered = (await queue.getPrintJobs()).find((job: { id: string }) => job.id === 'legacy-job');
    assert.equal(recovered?.status, 'failed', 'recovery quarantines pending jobs instead of automatically replaying');
    assert.equal(recovered?.branch_id, 'branch-1');
    assert.deepEqual(recovered?.payload_snapshot, legacyJob.payload_snapshot, 'recovery preserves the historical payload snapshot');
    assert.deepEqual(await queue.claimLegacyPrintJobs(['legacy-job'], 'branch-1', true), { claimed: 0, skipped: 1 }, 'recovery is idempotent');
    storage.state.branch = { branch_id: null, global_view: true, accessible_branch_ids: ['branch-1', 'branch-2'] };
    const globalJob = await queue.enqueuePrintJob({ type: 'receipt', printer_profile_id: 'p-1', payload_snapshot: snapshot });
    assert.equal(globalJob.branch_context_global_view, true, 'global-view jobs snapshot their authorized mode');
    storage.state.branch = { branch_id: 'branch-1', global_view: false, accessible_branch_ids: ['branch-1', 'branch-2'] };
    assert.equal((await queue.getPrintJobs()).some((job: { id: string }) => job.id === globalJob.id), false, 'a global-view job is hidden after switching to branch mode');
    storage.state.owner = { tenant_slug: 'tenant-b', device_id: 'device-1', user_id: 7 };
    assert.equal((await queue.getLegacyPrintJobSummaries(true)).length, 0, 'a second tenant cannot see the claimed legacy job');
    storage.state.owner = { tenant_slug: 'tenant-a', device_id: 'device-1', user_id: 7 };

    storage.state.owner = { tenant_slug: 'tenant-a', device_id: 'device-1', user_id: 8 };
    assert.equal((await queue.getPrintJobs()).length, 0, 'another same-tenant user cannot read old employee receipt payloads');
    storage.state.owner = { tenant_slug: 'tenant-b', device_id: 'device-1', user_id: 7 };
    assert.equal((await queue.getPrintJobs()).length, 0, 'another tenant cannot read receipt payloads');
    storage.state.owner = { tenant_slug: 'tenant-a', device_id: 'device-1', user_id: 7 };
    assert.equal((await queue.getPrintJobs()).length, 2, 'original owner can resume after re-login');

    await queue.setPrintJobStatus(created.id, 'printing');
    const scopedKey = storage.key(storage.state.owner as Owner);
    const raw = JSON.parse(storage.kv[scopedKey]) as Record<string, unknown>[];
    const staleTarget = raw.find((job) => job.id === created.id);
    assert.ok(staleTarget);
    staleTarget.printing_at = new Date(Date.now() - 180000).toISOString();
    await storage.storageSet(scopedKey, raw);
    queue.invalidatePrintJobsCache();
    assert.equal(await queue.recoverStalePrintJobs(), 1);
    const stale = (await queue.getPrintJobs()).find((job: { id: string }) => job.id === created.id);
    assert.ok(stale);
    assert.equal(stale.status, 'failed');
    assert.match(stale.error_message ?? '', /inspect paper/);
    assert.equal((await queue.getPendingPrintJobs()).length, 0, 'ambiguous jobs never auto-replay');
    console.log('printQueue.spec.ts: OK');
  } finally { restore(); }
}

void main().catch((error) => { console.error('printQueue.spec.ts: FAIL'); console.error(error); process.exit(1); });
