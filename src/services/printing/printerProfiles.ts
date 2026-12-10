import type { PrinterProfile } from '@/types/printing';
import { defaultCharsPerLine, recommendedConnectionForPlatform } from './printerCapabilities';
import { storageGetArray, storageKeys, storageSet } from '@/services/storage';
import { createUuid } from '@/utils/uuid';
import { assertCanManagePrinterProfiles, assertPrinterBranchAccess, assertPrinterBranchContextUnchanged, assertPrinterOwnerUnchanged, getCurrentPrinterBranchContext, getCurrentPrinterOwner, isProfileOwnedByCurrentScope, printerProfilesStorageKey, type PrinterOwner } from './printerScope';
import { getLegacyPrinterRecoveryClaims, saveLegacyPrinterRecoveryClaims, withLegacyPrinterRecoveryLock } from './legacyPrinterRecovery';

function isPrinterProfile(item: unknown): item is PrinterProfile {
  return item != null && typeof item === 'object' && typeof (item as PrinterProfile).id === 'string' &&
    typeof (item as PrinterProfile).name === 'string' && typeof (item as PrinterProfile).role === 'string';
}

let profilesCacheKey: string | null = null;
let profilesCache: PrinterProfile[] | null = null;

export function invalidatePrinterProfilesCache(): void {
  profilesCacheKey = null;
  profilesCache = null;
}

async function readScopedProfiles(owner: PrinterOwner | null): Promise<PrinterProfile[]> {
  if (!owner) return [];
  const key = printerProfilesStorageKey(owner);
  if (profilesCacheKey === key && profilesCache) return profilesCache;
  const rows = (await storageGetArray(key, isPrinterProfile)).filter((p) => isProfileOwnedByCurrentScope(p, owner));
  const current = await getCurrentPrinterOwner();
  if (!current || current.tenant_slug !== owner.tenant_slug || current.device_id !== owner.device_id || current.user_id !== owner.user_id) return [];
  profilesCache = rows;
  profilesCacheKey = key;
  return profilesCache;
}

/** Read only this authenticated tenant and device. Shared profiles stay inside that scope. */
export async function getPrinterProfiles(branchId?: string | null): Promise<PrinterProfile[]> {
  const owner = await getCurrentPrinterOwner();
  const all = await readScopedProfiles(owner);
  const branch = await getCurrentPrinterBranchContext();
  if (branchId === undefined) {
    if (branch.global_view) {
      const visible = new Set(branch.accessible_branch_ids);
      return all.filter((profile) => !profile.branch_id || visible.has(profile.branch_id));
    }
    return all.filter((profile) => !profile.branch_id || profile.branch_id === branch.branch_id);
  }
  try { await assertPrinterBranchAccess(branchId); } catch { return []; }
  const normalized = branchId || null;
  return all.filter((p) => (p.branch_id ?? null) === normalized || p.branch_id == null);
}

/** Branch UI: only exact-branch profiles, excluding shared profiles. */
export async function getPrinterProfilesStrict(branchId: string): Promise<PrinterProfile[]> {
  try { await assertPrinterBranchAccess(branchId); } catch { return []; }
  return (await readScopedProfiles(await getCurrentPrinterOwner())).filter((p) => p.branch_id === branchId);
}

export async function savePrinterProfiles(profiles: PrinterProfile[]): Promise<void> {
  const owner = await assertCanManagePrinterProfiles();
  const branchContext = await getCurrentPrinterBranchContext();
  if (profiles.some((p) => p.owner && !isProfileOwnedByCurrentScope(p, owner))) {
    throw new Error('لا يمكن حفظ إعدادات طابعة تابعة لمنشأة أو جهاز آخر.');
  }
  const key = printerProfilesStorageKey(owner);
  const existing = (await storageGetArray(key, isPrinterProfile)).filter((p) => isProfileOwnedByCurrentScope(p, owner));
  const byId = new Map(existing.map((profile) => [profile.id, profile]));
  const seen = new Set<string>();
  const owned: PrinterProfile[] = [];
  for (const profile of profiles) {
    if (seen.has(profile.id)) throw new Error('لا يمكن حفظ ملف الطابعة نفسه أكثر من مرة.');
    seen.add(profile.id);
    const old = byId.get(profile.id);
    const supplied = Object.fromEntries(Object.entries(profile).filter(([, value]) => value !== undefined));
    const next = { ...old, ...supplied } as PrinterProfile;
    const changed = !old || JSON.stringify(old) !== JSON.stringify(next);
    if (changed) await assertPrinterBranchAccess(next.branch_id);
    owned.push({ ...next, owner: { tenant_slug: owner.tenant_slug, device_id: owner.device_id } });
  }
  const included = new Set(owned.map((profile) => profile.id));
  for (const profile of existing) if (!included.has(profile.id)) owned.push(profile);
  await assertPrinterOwnerUnchanged(owner);
  await assertPrinterBranchContextUnchanged(branchContext);
  await storageSet(key, owned);
  await assertPrinterOwnerUnchanged(owner);
  await assertPrinterBranchContextUnchanged(branchContext);
  profilesCacheKey = key;
  profilesCache = owned;
}

export async function getPrinterProfile(id: string): Promise<PrinterProfile | null> {
  return (await getPrinterProfiles()).find((p) => p.id === id) ?? null;
}

/** Create or patch without dropping advanced or future fields. Undefined means keep; null means clear. */
export async function upsertPrinterProfile(
  input: Partial<PrinterProfile> & Pick<PrinterProfile, 'name' | 'role'>,
  branchId?: string | null,
): Promise<PrinterProfile> {
  const owner = await assertCanManagePrinterProfiles();
  const profiles = await readScopedProfiles(owner);
  const existing = input.id ? profiles.find((p) => p.id === input.id) : undefined;
  if (input.id && !existing) throw new Error('ملف الطابعة غير متاح ضمن حسابك الحالي.');
  const supplied = Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)) as Partial<PrinterProfile>;
  const targetBranchId = input.branch_id !== undefined
    ? input.branch_id
    : existing ? (existing.branch_id ?? null) : (branchId ?? null);
  await assertPrinterBranchAccess(targetBranchId);
  const profile: PrinterProfile = {
    ...existing,
    ...supplied,
    id: existing?.id ?? createUuid(),
    name: input.name,
    role: input.role,
    connection_type: input.connection_type ?? existing?.connection_type ?? recommendedConnectionForPlatform(),
    paper_width: input.paper_width ?? existing?.paper_width ?? '80mm',
    branch_id: targetBranchId,
    ip: input.ip !== undefined ? input.ip : existing?.ip,
    port: input.port ?? existing?.port ?? 9100,
    bluetoothAddress: input.bluetoothAddress !== undefined ? input.bluetoothAddress : existing?.bluetoothAddress,
    airprintName: input.airprintName !== undefined ? input.airprintName : existing?.airprintName,
    mode: input.mode ?? existing?.mode ?? (input.encoding === 'utf8_image' ? 'escpos_image' : 'escpos_text'),
    encoding: input.encoding ?? existing?.encoding ?? 'utf8_image',
    code_page_preset: input.code_page_preset ?? existing?.code_page_preset ?? 'generic_clone',
    code_page_table: input.code_page_table !== undefined ? input.code_page_table : existing?.code_page_table,
    characters_per_line: input.characters_per_line ?? existing?.characters_per_line ?? defaultCharsPerLine(input.paper_width ?? '80mm'),
    cut_paper: input.cut_paper ?? existing?.cut_paper ?? true,
    enabled: input.enabled ?? existing?.enabled ?? true,
    owner: { tenant_slug: owner.tenant_slug, device_id: owner.device_id },
  };
  const next = existing ? profiles.map((p) => p.id === profile.id ? profile : p) : [...profiles, profile];
  await savePrinterProfiles(next);
  return profile;
}

export async function deletePrinterProfile(id: string): Promise<void> {
  const owner = await assertCanManagePrinterProfiles();
  const branchContext = await getCurrentPrinterBranchContext();
  const key = printerProfilesStorageKey(owner);
  const existing = (await storageGetArray(key, isPrinterProfile)).filter((p) =>
    isProfileOwnedByCurrentScope(p, owner),
  );
  const target = existing.find((p) => p.id === id);
  if (!target) return;
  await assertPrinterBranchAccess(target.branch_id);
  const remaining = existing.filter((p) => p.id !== id);
  await assertPrinterOwnerUnchanged(owner);
  await assertPrinterBranchContextUnchanged(branchContext);
  await storageSet(key, remaining);
  await assertPrinterOwnerUnchanged(owner);
  await assertPrinterBranchContextUnchanged(branchContext);
  profilesCacheKey = key;
  profilesCache = remaining;
}

export async function getEnabledProfilesByRole(role: PrinterProfile['role'], branchId?: string | null, strict = false): Promise<PrinterProfile[]> {
  const profiles = strict && branchId ? await getPrinterProfilesStrict(branchId) : await getPrinterProfiles(branchId);
  return profiles.filter((p) => p.enabled && p.role === role);
}

export type LegacyPrinterProfileSummary = Pick<PrinterProfile, 'id' | 'role' | 'connection_type' | 'paper_width' | 'branch_id' | 'enabled'>;

/** Legacy global rows are excluded until the signed-in user reviews and claims them. */
export async function getLegacyPrinterProfileSummaries(confirmedTenantOwnership: boolean): Promise<LegacyPrinterProfileSummary[]> {
  if (!confirmedTenantOwnership) throw new Error('أكّد ملكية هذه الإعدادات قبل مراجعتها.');
  const owner = await assertCanManagePrinterProfiles();
  const claims = await getLegacyPrinterRecoveryClaims();
  const owned = await readScopedProfiles(owner);
  const ownedIds = new Set(owned.map((profile) => profile.id));
  const legacy = (await storageGetArray(storageKeys.printerProfiles, isPrinterProfile)).filter((p) => {
    if (p.owner || ownedIds.has(p.id)) return false;
    const claim = claims.profiles[p.id];
    return !claim || (claim.tenant_slug === owner.tenant_slug && claim.device_id === owner.device_id);
  });
  await assertPrinterOwnerUnchanged(owner);
  return legacy.map(({ id, role, connection_type, paper_width, branch_id, enabled }) => ({ id, role, connection_type, paper_width, branch_id, enabled }));
}

/** Explicit, idempotent recovery. Source rows remain untouched for rollback and audit. */
export async function claimLegacyPrinterProfiles(ids: string[], confirmedTenantOwnership: boolean): Promise<{ claimed: number; skipped: number }> {
  if (!confirmedTenantOwnership) throw new Error('أكّد ملكية هذه الإعدادات قبل استعادتها.');
  return withLegacyPrinterRecoveryLock(async () => {
    const owner = await assertCanManagePrinterProfiles();
    const selected = new Set(ids);
    const legacy = (await storageGetArray(storageKeys.printerProfiles, isPrinterProfile)).filter((p) => !p.owner && selected.has(p.id));
    const claims = await getLegacyPrinterRecoveryClaims();
    const current = await readScopedProfiles(owner);
    const knownIds = new Set(current.map((p) => p.id));
    const claimable = legacy.filter((profile) => {
      const previous = claims.profiles[profile.id];
      return !previous || (previous.tenant_slug === owner.tenant_slug && previous.device_id === owner.device_id);
    });
    for (const profile of claimable) {
      await assertPrinterBranchAccess(profile.branch_id);
      claims.profiles[profile.id] = { tenant_slug: owner.tenant_slug, device_id: owner.device_id };
    }
    if (claimable.length) await saveLegacyPrinterRecoveryClaims(claims);
    const claimed = claimable.filter((profile) => !knownIds.has(profile.id)).map((profile) => ({
      ...profile,
      owner: { tenant_slug: owner.tenant_slug, device_id: owner.device_id },
    }));
    if (claimed.length) await savePrinterProfiles([...current, ...claimed]);
    await assertPrinterOwnerUnchanged(owner);
    return { claimed: claimed.length, skipped: ids.length - claimed.length };
  });
}

/** Retired migrations never mutate ambiguous global profiles or custom encoding. */
export async function migratePrinterEncodingV2(): Promise<number> { return 0; }
export async function migrateLegacyProfilesToBranch(_branchId: string | null): Promise<number> { return 0; }

export async function ensureDefaultCashierProfile(branchId?: string | null): Promise<PrinterProfile | null> {
  const profiles = await getPrinterProfiles(branchId);
  const cashier = profiles.find((p) => p.role === 'cashier');
  if (cashier) return cashier;
  return upsertPrinterProfile({
    name: 'طابعة الكاشير', role: 'cashier', connection_type: recommendedConnectionForPlatform(),
    paper_width: '80mm', port: 9100, enabled: false, encoding: 'utf8_image', code_page_preset: 'generic_clone',
  }, branchId);
}
