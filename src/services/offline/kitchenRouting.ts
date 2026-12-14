import type { KitchenRoutingRule } from '@/types/offline';
import type { CartLine } from '@/store/posStore';
import { storageGet, storageKeys, storageSet } from '@/services/storage';
import { createUuid } from '@/utils/uuid';
import { assertCanManagePrinterProfiles, assertPrinterBranchAccess, assertPrinterBranchContextUnchanged, assertPrinterOwnerUnchanged, getCurrentPrinterBranchContext, getCurrentPrinterOwner } from '@/services/printing/printerScope';
import { getPrinterProfile } from '@/services/printing/printerProfiles';

function routingKey(tenant: string, device: string): string {
  return `madar.print.kitchen_routing.v2.${encodeURIComponent(tenant)}.${encodeURIComponent(device)}`;
}

export async function getKitchenRoutingRules(branchId?: string): Promise<KitchenRoutingRule[]> {
  const owner = await getCurrentPrinterOwner();
  if (!owner) return [];
  const branchContext = await getCurrentPrinterBranchContext();
  if (branchId) {
    try { await assertPrinterBranchAccess(branchId); } catch { return []; }
  }
  const key = routingKey(owner.tenant_slug, owner.device_id);
  let all = (await storageGet<KitchenRoutingRule[]>(key)) ?? [];
  if (branchId) {
    const { useBranchStore } = await import('@/store/branchStore');
    const authorized = useBranchStore.getState().branches.some((branch) => String(branch.id) === String(branchId));
    if (authorized) {
      const legacy = (await storageGet<KitchenRoutingRule[]>(storageKeys.kitchenRoutingRules)) ?? [];
      const currentIds = new Set(all.map((rule) => rule.id));
      const verified: KitchenRoutingRule[] = [];
      for (const rule of legacy.filter((row) => row.branch_id === branchId && !currentIds.has(row.id))) {
        const profile = await getPrinterProfile(rule.printer_profile_id);
        if (profile && (!profile.branch_id || profile.branch_id === branchId)) verified.push(rule);
      }
      if (verified.length) {
        await assertPrinterOwnerUnchanged(owner);
        all = [...all, ...verified];
        await storageSet(key, all);
      }
    }
  }
  if (branchId) return all.filter((r) => r.branch_id === branchId && r.enabled);
  const allowed = new Set(branchContext.global_view ? branchContext.accessible_branch_ids : branchContext.branch_id ? [branchContext.branch_id] : []);
  return all.filter((rule) => allowed.has(rule.branch_id));
}

export async function saveKitchenRoutingRules(rules: KitchenRoutingRule[]): Promise<void> {
  const owner = await assertCanManagePrinterProfiles(['manage_branches', 'manage_kitchen', 'manage_settings']);
  const branchContext = await getCurrentPrinterBranchContext();
  const targetBranches = new Set(rules.map((rule) => rule.branch_id));
  if (!targetBranches.size && branchContext.branch_id) targetBranches.add(branchContext.branch_id);
  if (!targetBranches.size) throw new Error('اختر فرعاً قبل حفظ توجيه الطباعة.');
  for (const rule of rules) {
    await assertPrinterBranchAccess(rule.branch_id);
    const profile = await getPrinterProfile(rule.printer_profile_id);
    if (!profile || (profile.branch_id && profile.branch_id !== rule.branch_id)) {
      throw new Error('توجيه الطباعة يشير إلى طابعة غير متاحة لهذا الفرع.');
    }
  }
  for (const branchId of targetBranches) await assertPrinterBranchAccess(branchId);
  await assertPrinterOwnerUnchanged(owner);
  await assertPrinterBranchContextUnchanged(branchContext);
  const key = routingKey(owner.tenant_slug, owner.device_id);
  const all = (await storageGet<KitchenRoutingRule[]>(key)) ?? [];
  const next = [...all.filter((rule) => !targetBranches.has(rule.branch_id)), ...rules];
  await storageSet(key, next);
  await assertPrinterOwnerUnchanged(owner);
  await assertPrinterBranchContextUnchanged(branchContext);
}

export async function upsertKitchenRoutingRule(rule: Omit<KitchenRoutingRule, 'id'> & { id?: string }): Promise<KitchenRoutingRule> {
  const all = await getKitchenRoutingRules();
  const row: KitchenRoutingRule = { ...rule, id: rule.id ?? createUuid() };
  const next = all.some((r) => r.id === row.id) ? all.map((r) => (r.id === row.id ? row : r)) : [...all, row];
  await saveKitchenRoutingRules(next);
  return row;
}

export function resolveKitchenProfilesForCart(
  lines: CartLine[],
  products: { id: number; category_id?: number | null }[],
  rules: KitchenRoutingRule[],
): { profileId: string; lines: CartLine[]; ticketType: KitchenRoutingRule['ticket_type'] }[] {
  const groups = new Map<string, { profileId: string; lines: CartLine[]; ticketType: KitchenRoutingRule['ticket_type'] }>();
  for (const line of lines) {
    const product = products.find((p) => p.id === line.product_id);
    const categoryId = product?.category_id ?? null;
    const rule =
      rules.find((r) => r.product_id === line.product_id) ??
      (categoryId != null ? rules.find((r) => r.category_id === categoryId) : undefined) ??
      rules.find((r) => !r.product_id && !r.category_id);
    if (!rule) continue;
    const key = `${rule.printer_profile_id}:${rule.ticket_type}`;
    const existing = groups.get(key);
    if (existing) {
      existing.lines.push(line);
    } else {
      groups.set(key, { profileId: rule.printer_profile_id, lines: [line], ticketType: rule.ticket_type });
    }
  }
  return [...groups.values()];
}
