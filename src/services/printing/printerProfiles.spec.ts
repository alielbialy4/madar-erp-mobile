/** Run: npm exec tsx src/services/printing/printerProfiles.spec.ts */
import assert from 'node:assert/strict';
import path from 'node:path';
import Module from 'node:module';

const root = path.resolve(__dirname, '..', '..', '..');
const storageIndexPath = path.join(root, 'services/storage/index.ts');
const storageAsyncPath = path.join(root, 'services/storage/async.ts');
const storageKeysPath = path.join(root, 'services/storage/keys.ts');
const uuidPath = path.join(root, 'utils/uuid.ts');
const capsPath = path.join(__dirname, 'printerCapabilities.ts');
const typesPath = path.join(root, 'types/printing.ts');

type Owner = { tenant_slug: string; device_id: string; user_id: number };
type KV = Record<string, string>;

function makeStorageStub() {
  const kv: KV = {};
  const scope: { owner: Owner; canManage: boolean; branch_id: string | null; accessible_branch_ids: string[] } = {
    owner: { tenant_slug: 'tenant-a', device_id: 'device-a', user_id: 10 },
    canManage: true,
    branch_id: 'branch-1',
    accessible_branch_ids: ['branch-1', 'branch-2', 'branch-x'],
  };
  const storageKeys = {
    authSession: 'madar.auth.session', tenantSlug: 'madar.tenant.slug', tenantPrimaryHex: 'madar.tenant.primary_hex',
    activeBranch: 'madar.branch.active', branchViewMode: 'madar.branch.view_mode', posCatalog: 'madar.pos.catalog',
    posPendingOrders: 'madar.pos.pending_orders', posTableCarts: 'madar.pos.table_carts',
    posLocallyOccupiedTables: 'madar.pos.locally_occupied_tables', posFailedOrders: 'madar.pos.failed_orders',
    offlineQueue: 'madar.offline.queue', cachedUser: 'madar.auth.cached_user', printerProfiles: 'madar.print.profiles',
    printJobsQueue: 'madar.print.jobs', kitchenRoutingRules: 'madar.print.kitchen_routing',
    printDiagnostics: 'madar.print.diagnostics', printerRecoveryClaims: 'madar.print.recovery_claims.v1', heldCartsLocal: 'madar.pos.held_carts_local',
    recentRoutes: 'madar.nav.recent', reportsRecent: 'reports_recent', offlineTableOps: 'madar.offline.table_ops',
    printerInstallationId: 'madar.print.installation_id',
  };
  const keyFor = (owner = scope.owner) => `madar.print.profiles.v3.${owner.tenant_slug}.${owner.device_id}`;
  const stub = {
    kv, scope, storageKeys, keyFor,
    failNextWrite: null as string | null,
    storageGet: async (key: string) => key in kv ? JSON.parse(kv[key]) as unknown : null,
    storageSet: async (key: string, value: unknown) => {
      if (stub.failNextWrite === key) { stub.failNextWrite = null; throw new Error('simulated interrupted storage write'); }
      kv[key] = JSON.stringify(value);
    },
    storageGetArray: async <T>(key: string, valid: (item: unknown) => item is T): Promise<T[]> => {
      if (!(key in kv)) return [];
      const raw = JSON.parse(kv[key]) as unknown;
      return Array.isArray(raw) ? raw.filter(valid) : [];
    },
  };
  return stub;
}

function installStub(stub: ReturnType<typeof makeStorageStub>) {
  const require = Module.createRequire(import.meta.url);
  for (const p of [storageIndexPath, storageAsyncPath, storageKeysPath, uuidPath, capsPath]) delete require.cache[p];
  const originalLoad = (Module as unknown as { _load: (req: string, parent: Module, isMain: boolean) => unknown })._load;
  (Module as unknown as { _load: typeof originalLoad })._load = function (req: string, parent: Module | undefined, isMain: boolean) {
    if ([storageIndexPath, storageAsyncPath, '@/services/storage', '@/services/storage/async', '@/services/storage/index'].includes(req)) {
      return { storageGet: stub.storageGet, storageSet: stub.storageSet, storageGetArray: stub.storageGetArray, storageKeys: stub.storageKeys };
    }
    if (req === storageKeysPath || req === '@/services/storage/keys') return { storageKeys: stub.storageKeys };
    if (req === uuidPath || req === '@/utils/uuid') { let n = 0; return { createUuid: () => `uuid-${++n}` }; }
    if (req === capsPath || req === './printerCapabilities') return { defaultCharsPerLine: () => 48, recommendedConnectionForPlatform: () => 'network_tcp' };
    if (req === typesPath || req === '@/types/printing') return {};
    if (req === './printerScope') return {
      getCurrentPrinterOwner: async () => stub.scope.owner,
      getCurrentPrinterBranchContext: async () => ({
        branch_id: stub.scope.branch_id,
        global_view: true,
        accessible_branch_ids: stub.scope.accessible_branch_ids,
      }),
      assertCanManagePrinterProfiles: async () => {
        if (!stub.scope.canManage) throw new Error('permission denied');
        return stub.scope.owner;
      },
      assertPrinterOwnerUnchanged: async () => undefined,
      assertPrinterBranchAccess: async (branchId: string | null | undefined) => {
        if (branchId && !stub.scope.accessible_branch_ids.includes(branchId)) throw new Error('branch denied');
      },
      assertPrinterBranchContextUnchanged: async () => undefined,
      isProfileOwnedByCurrentScope: (record: { owner?: Owner }, owner: Owner) =>
        record.owner?.tenant_slug === owner.tenant_slug && record.owner?.device_id === owner.device_id,
      printerProfilesStorageKey: stub.keyFor,
    };
    return originalLoad.call(this, req, parent as Module, isMain);
  };
  return () => { (Module as unknown as { _load: unknown })._load = originalLoad; };
}

async function fresh() {
  const require = Module.createRequire(import.meta.url);
  delete require.cache[path.join(__dirname, 'printerProfiles.ts')];
  const stub = makeStorageStub();
  const restore = installStub(stub);
  try { return { mod: require('./printerProfiles'), stub }; }
  finally { restore(); }
}

async function main() {
  {
    const { mod, stub } = await fresh();
    await stub.storageSet(stub.keyFor(), [
      { id: 'a', name: 'Shared', role: 'cashier', branch_id: null, owner: { tenant_slug: 'tenant-a', device_id: 'device-a' } },
      { id: 'b', name: 'B1', role: 'cashier', branch_id: 'branch-1', enabled: true, owner: { tenant_slug: 'tenant-a', device_id: 'device-a' } },
      { id: 'c', name: 'B2', role: 'kitchen', branch_id: 'branch-2', owner: { tenant_slug: 'tenant-a', device_id: 'device-a' } },
      { id: 'foreign', name: 'Foreign', role: 'cashier', branch_id: 'branch-1', owner: { tenant_slug: 'tenant-b', device_id: 'device-a' } },
    ]);
    assert.deepEqual((await mod.getPrinterProfiles('branch-1')).map((p: { id: string }) => p.id).sort(), ['a', 'b']);
    assert.deepEqual((await mod.getPrinterProfilesStrict('branch-1')).map((p: { id: string }) => p.id), ['b']);
    assert.deepEqual(await mod.getPrinterProfiles('branch-secret'), [], 'unavailable branch profiles stay hidden');
    assert.deepEqual(await mod.getPrinterProfilesStrict('branch-secret'), [], 'strict branch reads fail closed');
    await mod.upsertPrinterProfile({ id: 'b', name: 'Branch one renamed', role: 'cashier' }, 'branch-1');
    let persisted = JSON.parse(stub.kv[stub.keyFor()]) as { id: string; name: string }[];
    assert.equal(persisted.find((profile) => profile.id === 'c')?.name, 'B2', 'saving one branch never erases profiles hidden in another branch');
    stub.scope.accessible_branch_ids = ['branch-1'];
    await mod.upsertPrinterProfile({ id: 'b', name: 'Restricted user edit', role: 'cashier' }, 'branch-1');
    persisted = JSON.parse(stub.kv[stub.keyFor()]) as { id: string; name: string }[];
    assert.equal(persisted.find((profile) => profile.id === 'c')?.name, 'B2', 'branch-restricted users preserve inaccessible branch records');
    stub.scope.owner = { ...stub.scope.owner, user_id: 11 };
    assert.deepEqual((await mod.getPrinterProfiles()).map((profile: { id: string }) => profile.id).sort(), ['a', 'b'], 'another employee can use shared and authorized branch profiles only');
    stub.scope.owner = { ...stub.scope.owner, tenant_slug: 'tenant-b' };
    assert.equal((await mod.getPrinterProfiles()).length, 0, 'another tenant cannot read this device’s profiles');
  }
  {
    const { mod, stub } = await fresh();
    const created = await mod.upsertPrinterProfile({ name: 'New', role: 'cashier' }, 'branch-x');
    assert.equal(created.branch_id, 'branch-x');
    assert.deepEqual(created.owner, { tenant_slug: 'tenant-a', device_id: 'device-a' });
    assert.equal((await mod.getPrinterProfile(created.id))?.name, 'New');
    const saved = JSON.parse(stub.kv[stub.keyFor()]) as Record<string, unknown>[];
    assert.equal(saved[0].port, 9100);
    assert.equal(saved[0].paper_width, '80mm');
  }
  {
    const { mod, stub } = await fresh();
    const original = {
      id: 'tcp-custom', name: 'TCP custom', role: 'cashier', connection_type: 'network_tcp', paper_width: '58mm',
      branch_id: 'branch-1', ip: '10.0.0.42', port: 9200, mode: 'escpos_text', encoding: 'windows1256',
      code_page_preset: 'epson', code_page_table: { cp864: 37, windows1256: 16 }, characters_per_line: 31,
      cut_paper: false, enabled: false, customFutureFlag: { preserve: true },
      owner: { tenant_slug: 'tenant-a', device_id: 'device-a' },
    };
    await stub.storageSet(stub.keyFor(), [original]);
    const edited = await mod.upsertPrinterProfile({ id: original.id, name: 'Renamed', role: 'cashier' }, 'branch-1');
    assert.equal(edited.name, 'Renamed');
    assert.equal(edited.port, 9200);
    assert.equal(edited.ip, '10.0.0.42');
    assert.equal(edited.encoding, 'windows1256');
    assert.deepEqual(edited.code_page_table, { cp864: 37, windows1256: 16 });
    assert.equal(edited.customFutureFlag.preserve, true);
    const resized = await mod.upsertPrinterProfile({ id: original.id, name: 'Renamed', role: 'cashier', paper_width: '80mm' }, 'branch-1');
    assert.equal(resized.paper_width, '80mm');
    assert.equal(resized.characters_per_line, 31, 'paper-size edits preserve customized character width');
    assert.equal(resized.cut_paper, false, 'paper-size edits preserve explicit false settings');
    assert.equal(resized.port, 9200, 'paper-size edits preserve a custom port');
    await mod.upsertPrinterProfile({ id: original.id, name: 'Renamed', role: 'cashier', ip: null }, 'branch-1');
    assert.equal((await mod.getPrinterProfile(original.id))?.ip, null, 'explicit null clears; omission preserves');
    const shared = { ...original, id: 'shared', branch_id: null };
    await stub.storageSet(stub.keyFor(), [shared]);
    mod.invalidatePrinterProfilesCache();
    const editedShared = await mod.upsertPrinterProfile({ id: 'shared', name: 'Shared edited', role: 'cashier' }, 'branch-1');
    assert.equal(editedShared.branch_id, null, 'editing a shared profile does not silently bind it to the active branch');
    stub.scope.accessible_branch_ids = ['branch-1'];
    await assert.rejects(() => mod.upsertPrinterProfile({ name: 'Forbidden', role: 'cashier' }, 'branch-secret'), /branch denied/);
  }
  {
    const { mod, stub } = await fresh();
    const legacy = { id: 'old', name: 'Old TCP', role: 'cashier', branch_id: 'branch-1', ip: '10.2.0.5', port: 9100, custom: 'kept' };
    await stub.storageSet(stub.storageKeys.printerProfiles, [legacy]);
    assert.equal((await mod.getPrinterProfiles()).length, 0, 'unowned legacy profiles are quarantined');
    await assert.rejects(() => mod.getLegacyPrinterProfileSummaries(false), /أكّد/);
    assert.equal((await mod.getLegacyPrinterProfileSummaries(true)).length, 1);
    stub.failNextWrite = stub.keyFor();
    await assert.rejects(() => mod.claimLegacyPrinterProfiles(['old'], true), /interrupted/);
    assert.equal((await mod.getLegacyPrinterProfileSummaries(true)).length, 1, 'a same-tenant interrupted claim remains resumable');
    assert.deepEqual(await mod.claimLegacyPrinterProfiles(['old'], true), { claimed: 1, skipped: 0 });
    assert.deepEqual(await mod.claimLegacyPrinterProfiles(['old'], true), { claimed: 0, skipped: 1 }, 'recovery is idempotent');
    assert.deepEqual(JSON.parse(stub.kv[stub.storageKeys.printerProfiles]), [legacy], 'legacy source is retained byte-for-byte as data');
    assert.equal((await mod.getPrinterProfile('old'))?.custom, 'kept');
    stub.scope.owner = { ...stub.scope.owner, tenant_slug: 'tenant-b' };
    assert.equal((await mod.getLegacyPrinterProfileSummaries(true)).length, 0, 'a second tenant cannot see a legacy profile claimed by the first tenant');
    assert.deepEqual(await mod.claimLegacyPrinterProfiles(['old'], true), { claimed: 0, skipped: 1 }, 'a second tenant cannot claim the original legacy row');
    stub.scope.canManage = false;
    await assert.rejects(() => mod.upsertPrinterProfile({ id: 'old', name: 'No', role: 'cashier' }), /permission denied/);
  }
  {
    const { mod } = await fresh();
    assert.equal(await mod.migrateLegacyProfilesToBranch('branch-1'), 0, 'ambiguous legacy records are never assigned automatically');
    assert.equal(await mod.migratePrinterEncodingV2(), 0, 'custom print mode is not rewritten during migration');
  }
  {
    const { mod, stub } = await fresh();
    const legacyFixtures = [
      {
        id: 'legacy-tcp-text-58', name: 'Legacy text 58', role: 'cashier', connection_type: 'network_tcp', paper_width: '58mm',
        branch_id: 'branch-1', ip: '10.0.0.41', port: 9100, mode: 'escpos_text', encoding: 'windows1256',
        code_page_preset: 'epson', code_page_table: { cp864: 37, windows1256: 16 }, characters_per_line: 32,
        cut_paper: false, enabled: true, customDriverFlag: 'tcp-text',
      },
      {
        id: 'legacy-tcp-raster-80', name: 'Legacy raster 80', role: 'bar', connection_type: 'network_tcp', paper_width: '80mm',
        branch_id: null, ip: '10.0.0.42', port: 9200, mode: 'escpos_image', encoding: 'utf8_image',
        characters_per_line: 48, cut_paper: true, enabled: false, customDriverFlag: 'tcp-raster',
      },
      {
        id: 'legacy-bluetooth', name: 'Legacy Bluetooth', role: 'kitchen', connection_type: 'bluetooth_android', paper_width: '80mm',
        branch_id: 'branch-2', bluetoothAddress: 'AA:BB:CC:DD:EE:01', mode: 'escpos_image', encoding: 'utf8_image',
        enabled: true, customDriverFlag: 'paired-device',
      },
      {
        id: 'legacy-airprint', name: 'Legacy AirPrint', role: 'report', connection_type: 'airprint_ios', paper_width: '80mm',
        branch_id: null, airprintName: 'Front Desk Printer', mode: 'escpos_image', encoding: 'utf8_image',
        enabled: true, customDriverFlag: 'system-picker',
      },
      {
        id: 'legacy-disabled', name: 'Legacy disabled', role: 'shift', connection_type: 'disabled', paper_width: '58mm',
        branch_id: 'branch-1', enabled: false, customDriverFlag: 'parked-profile',
      },
    ];
    await stub.storageSet(stub.storageKeys.printerProfiles, legacyFixtures);
    assert.equal((await mod.getLegacyPrinterProfileSummaries(true)).length, legacyFixtures.length);
    assert.deepEqual(await mod.claimLegacyPrinterProfiles(legacyFixtures.map((p) => p.id), true), { claimed: 5, skipped: 0 });
    const claimed = await mod.getPrinterProfiles();
    assert.equal(claimed.length, legacyFixtures.length, 'shared, branch-specific, and disabled profiles all remain available in their authorized scope');
    for (const legacy of legacyFixtures) {
      const recovered = claimed.find((profile: { id: string }) => profile.id === legacy.id);
      assert.ok(recovered, `profile ${legacy.id} retains its identity`);
      for (const [key, value] of Object.entries(legacy)) assert.deepEqual(recovered[key], value, `${legacy.id}.${key} survives the claim`);
      assert.deepEqual(recovered.owner, { tenant_slug: 'tenant-a', device_id: 'device-a' });
    }
    assert.deepEqual(JSON.parse(stub.kv[stub.storageKeys.printerProfiles]), legacyFixtures, 'all ambiguous source profiles remain available for recovery');
    assert.deepEqual(await mod.claimLegacyPrinterProfiles(legacyFixtures.map((p) => p.id), true), { claimed: 0, skipped: 5 }, 'multi-profile recovery is idempotent');
  }
  console.log('printerProfiles.spec.ts: OK');
}

void main().catch((error) => { console.error('printerProfiles.spec.ts: FAIL'); console.error(error); process.exit(1); });
