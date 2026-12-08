import { storageGet, storageGetRecord, storageSet } from '@/services/storage';
import { getEnabledProfilesByRole, getPrinterProfile, getPrinterProfilesStrict } from './printerProfiles';
import { assertCanManagePrinterProfiles, assertPrinterBranchAccess, assertPrinterOwnerUnchanged, getCurrentPrinterOwner } from './printerScope';
import type { PrinterProfile } from '@/types/printing';

export type BranchPrintBinding = { defaultReceiptProfileId: string | null; updatedAt: string };
export type ServerPrinterMap = Record<string, string>;

function branchKey(prefix: string, tenant: string, device: string, branchId: string): string {
  return `${prefix}.v2.${encodeURIComponent(tenant)}.${encodeURIComponent(device)}.${encodeURIComponent(branchId)}`;
}

async function scopedKeys(branchId: string): Promise<{ binding: string; serverMap: string } | null> {
  const owner = await getCurrentPrinterOwner();
  if (!owner) return null;
  try { await assertPrinterBranchAccess(branchId); } catch { return null; }
  return {
    binding: branchKey('madar.print.branch_binding', owner.tenant_slug, owner.device_id, branchId),
    serverMap: branchKey('madar.print.server_printer_map', owner.tenant_slug, owner.device_id, branchId),
  };
}

async function branchIsAuthorized(branchId: string): Promise<boolean> {
  const { useBranchStore } = await import('@/store/branchStore');
  return useBranchStore.getState().branches.some((branch) => String(branch.id) === String(branchId));
}

async function migrateLegacyBinding(branchId: string, key: string): Promise<BranchPrintBinding | null> {
  if (!(await branchIsAuthorized(branchId))) return null;
  const legacy = await storageGet<BranchPrintBinding>(`madar.print.branch_binding.${branchId}`);
  if (!legacy?.defaultReceiptProfileId) return null;
  const profile = await getPrinterProfile(legacy.defaultReceiptProfileId);
  if (!profile || (profile.branch_id && profile.branch_id !== branchId)) return null;
  const owner = await getCurrentPrinterOwner();
  if (!owner) return null;
  await assertPrinterOwnerUnchanged(owner);
  await storageSet(key, legacy);
  return legacy;
}

async function migrateLegacyServerMap(branchId: string, key: string): Promise<ServerPrinterMap> {
  if (!(await branchIsAuthorized(branchId))) return {};
  const legacy = await storageGetRecord<ServerPrinterMap>(`madar.print.server_printer_map.${branchId}`);
  const valid: ServerPrinterMap = {};
  for (const [serverId, localId] of Object.entries(legacy)) {
    const profile = await getPrinterProfile(localId);
    if (profile && (!profile.branch_id || profile.branch_id === branchId)) valid[serverId] = localId;
  }
  if (Object.keys(valid).length) {
    const owner = await getCurrentPrinterOwner();
    if (owner) {
      await assertPrinterOwnerUnchanged(owner);
      await storageSet(key, valid);
    }
  }
  return valid;
}

export async function getBranchPrintBinding(branchId: string): Promise<BranchPrintBinding | null> {
  const keys = await scopedKeys(branchId);
  if (!keys) return null;
  return (await storageGet<BranchPrintBinding>(keys.binding)) ?? migrateLegacyBinding(branchId, keys.binding);
}

export async function saveBranchPrintBinding(branchId: string, defaultReceiptProfileId: string | null): Promise<BranchPrintBinding> {
  const owner = await assertCanManagePrinterProfiles();
  await assertPrinterBranchAccess(branchId);
  const keys = owner ? await scopedKeys(branchId) : null;
  if (!owner || !keys) throw new Error('سجّل الدخول قبل تعديل طابعة الفرع.');
  if (defaultReceiptProfileId) {
    const profile = await getPrinterProfile(defaultReceiptProfileId);
    if (!profile || profile.role !== 'cashier' || (profile.branch_id && profile.branch_id !== branchId)) {
      throw new Error('اختر طابعة إيصالات متاحة لهذا الفرع.');
    }
  }
  const binding: BranchPrintBinding = { defaultReceiptProfileId, updatedAt: new Date().toISOString() };
  await assertPrinterOwnerUnchanged(owner);
  await storageSet(keys.binding, binding);
  return binding;
}

export async function getServerPrinterMap(branchId: string): Promise<ServerPrinterMap> {
  const keys = await scopedKeys(branchId);
  if (!keys) return {};
  const scoped = await storageGetRecord<ServerPrinterMap>(keys.serverMap);
  return Object.keys(scoped).length ? scoped : migrateLegacyServerMap(branchId, keys.serverMap);
}

export async function saveServerPrinterMap(branchId: string, map: ServerPrinterMap): Promise<void> {
  const owner = await assertCanManagePrinterProfiles(['manage_branches', 'manage_kitchen', 'manage_settings']);
  await assertPrinterBranchAccess(branchId);
  const keys = owner ? await scopedKeys(branchId) : null;
  if (!owner || !keys) throw new Error('سجّل الدخول قبل تعديل ربط الطابعات.');
  for (const profileId of Object.values(map)) {
    const profile = await getPrinterProfile(profileId);
    if (!profile || (profile.branch_id && profile.branch_id !== branchId)) {
      throw new Error('ربط طابعة يشير إلى ملف غير متاح لهذا الفرع.');
    }
  }
  await assertPrinterOwnerUnchanged(owner);
  await storageSet(keys.serverMap, map);
}

export async function mapServerPrinterToLocal(branchId: string, serverPrinterId: string, localProfileId: string | null): Promise<ServerPrinterMap> {
  const map = await getServerPrinterMap(branchId);
  if (localProfileId) map[serverPrinterId] = localProfileId;
  else delete map[serverPrinterId];
  await saveServerPrinterMap(branchId, map);
  return map;
}

/** Resolve by local device binding, server association, then current branch cashier fallback. */
export async function resolveReceiptProfile(branchId: string, serverProfileId?: string | null): Promise<PrinterProfile | null> {
  const binding = await getBranchPrintBinding(branchId);
  const candidateIds = [binding?.defaultReceiptProfileId, serverProfileId?.trim() || null]
    .filter(Boolean) as string[];
  for (const id of candidateIds) {
    const profile = await getPrinterProfile(id);
    if (profile?.enabled && profile.role === 'cashier' && (!profile.branch_id || profile.branch_id === branchId)) return profile;
  }
  return (await getEnabledProfilesByRole('cashier', branchId, true))[0] ?? null;
}

export async function countBranchPrinters(branchId: string): Promise<number> {
  return (await getPrinterProfilesStrict(branchId)).length;
}
