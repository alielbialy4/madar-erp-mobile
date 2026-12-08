import { storageGet, storageKeys, storageSet } from '@/services/storage';
import { createUuid } from '@/utils/uuid';
import { canUseGlobalView, hasPermission } from '@/utils/permissions';
import type { PrinterProfile } from '@/types/printing';
import { assertPrinterExecutionSnapshotCurrent } from './printerExecutionSnapshot';

export type PrinterOwner = {
  tenant_slug: string;
  device_id: string;
  user_id: number;
};

export type PrinterBranchContext = {
  branch_id: string | null;
  global_view: boolean;
  accessible_branch_ids: string[];
};

let installationIdPromise: Promise<string> | null = null;

/**
 * Printer records fail closed until the authenticated tenant and user are known.
 * The installation id is device-local; the tenant and user remain authorization
 * boundaries, so a shared device never makes one tenant's records visible to another.
 */
export async function getCurrentPrinterOwner(): Promise<PrinterOwner | null> {
  const { useAuthStore } = await import('@/store/authStore');
  const auth = useAuthStore.getState();
  const tenant = auth.tenantSlug?.trim();
  const userId = auth.user?.id;
  if (!auth.token || !tenant || !Number.isFinite(userId) || !userId) return null;

  if (!installationIdPromise) {
    installationIdPromise = (async () => {
      const saved = await storageGet<string>(storageKeys.printerInstallationId);
      if (saved) return saved;
      const created = createUuid();
      await storageSet(storageKeys.printerInstallationId, created);
      return created;
    })();
  }
  const deviceId = await installationIdPromise;
  return { tenant_slug: tenant, device_id: deviceId, user_id: Number(userId) };
}

/** Snapshot of the tenant branches visible to this authenticated employee. */
export async function getCurrentPrinterBranchContext(): Promise<PrinterBranchContext> {
  const [{ useAuthStore }, { useBranchStore }] = await Promise.all([
    import('@/store/authStore'),
    import('@/store/branchStore'),
  ]);
  const user = useAuthStore.getState().user;
  const branchState = useBranchStore.getState();
  const activeBranchId = branchState.viewMode === 'branch'
    ? branchState.activeBranch?.id ?? user?.current_branch_id ?? null
    : null;
  const accessible = new Set<string>([
    ...(user?.branch_ids ?? []),
    ...(branchState.branches ?? []).map((branch) => String(branch.id)),
  ]);
  if (user?.current_branch_id) accessible.add(String(user.current_branch_id));
  if (activeBranchId) accessible.add(String(activeBranchId));
  return {
    branch_id: activeBranchId ? String(activeBranchId) : null,
    global_view: branchState.viewMode === 'global' && canUseGlobalView(user),
    accessible_branch_ids: [...accessible],
  };
}

export async function assertPrinterBranchAccess(branchId: string | null | undefined): Promise<void> {
  if (!branchId) return;
  const context = await getCurrentPrinterBranchContext();
  if (!context.accessible_branch_ids.includes(String(branchId))) {
    throw new Error('هذا الفرع غير متاح لحسابك الحالي.');
  }
}

export async function assertPrinterBranchContextUnchanged(expected: Pick<PrinterBranchContext, 'branch_id' | 'global_view'>): Promise<void> {
  const current = await getCurrentPrinterBranchContext();
  if (current.branch_id !== expected.branch_id || current.global_view !== expected.global_view) {
    throw new Error('تغيّر الفرع أثناء إعداد الطباعة. راجع الفرع الحالي ثم أعد المحاولة.');
  }
}

export async function assertPrinterExecutionBranch(branchId: string | null | undefined): Promise<void> {
  if (!branchId) return;
  const context = await getCurrentPrinterBranchContext();
  if (!context.accessible_branch_ids.includes(String(branchId))) {
    throw new Error('مهمة الطباعة تخص فرعاً غير متاح لحسابك الحالي.');
  }
  if (!context.global_view && context.branch_id !== String(branchId)) {
    throw new Error('غيّر الفرع النشط إلى الفرع المرتبط بمهمة الطباعة قبل إعادة المحاولة.');
  }
}

export function printerProfilesStorageKey(owner: PrinterOwner): string {
  return `madar.print.profiles.v3.${encodeURIComponent(owner.tenant_slug)}.${encodeURIComponent(owner.device_id)}`;
}

export function printJobsStorageKey(owner: PrinterOwner): string {
  return `madar.print.jobs.v3.${encodeURIComponent(owner.tenant_slug)}.${encodeURIComponent(owner.device_id)}.${owner.user_id}`;
}

export function printDiagnosticsStorageKey(owner: PrinterOwner): string {
  return `madar.print.diagnostics.v2.${encodeURIComponent(owner.tenant_slug)}.${encodeURIComponent(owner.device_id)}.${owner.user_id}`;
}

export function isProfileOwnedByCurrentScope(
  record: { owner?: { tenant_slug?: string; device_id?: string } },
  owner: PrinterOwner,
): boolean {
  return record.owner?.tenant_slug === owner.tenant_slug && record.owner?.device_id === owner.device_id;
}

export function isJobOwnedByCurrentScope(
  record: { owner?: { tenant_slug?: string; device_id?: string; user_id?: number } },
  owner: PrinterOwner,
): boolean {
  return (
    record.owner?.tenant_slug === owner.tenant_slug &&
    record.owner?.device_id === owner.device_id &&
    record.owner?.user_id === owner.user_id
  );
}

export async function assertPrinterOwnerUnchanged(owner: PrinterOwner): Promise<void> {
  const current = await getCurrentPrinterOwner();
  if (
    !current ||
    current.tenant_slug !== owner.tenant_slug ||
    current.device_id !== owner.device_id ||
    current.user_id !== owner.user_id
  ) {
    throw new Error('انتهت جلسة الطباعة أو تغير الحساب. سجّل الدخول مجدداً قبل إرسال مهمة الطباعة.');
  }
}

export async function assertProfileExecutionCurrent(profile: {
  owner?: { tenant_slug?: string; device_id?: string };
  _execution_user_id?: number;
  _execution_branch_id?: string | null;
  _execution_global_view?: boolean;
}): Promise<void> {
  const current = await getCurrentPrinterOwner();
  const branch = await getCurrentPrinterBranchContext();
  assertPrinterExecutionSnapshotCurrent(profile, current, branch);
}

export async function bindProfileToExecution(profile: PrinterProfile): Promise<PrinterProfile> {
  const owner = await getCurrentPrinterOwner();
  if (!owner) throw new Error('انتهت الجلسة. سجّل الدخول قبل الطباعة.');
  const branch = await getCurrentPrinterBranchContext();
  const priorExecution = profile as PrinterProfile & {
    _execution_user_id?: number;
    _execution_branch_id?: string | null;
    _execution_global_view?: boolean;
  };
  await assertPrinterBranchAccess(profile.branch_id);
  if (priorExecution._execution_user_id != null || priorExecution._execution_branch_id !== undefined || priorExecution._execution_global_view !== undefined) {
    assertPrinterExecutionSnapshotCurrent(priorExecution, owner, branch);
  }
  if (profile.branch_id && !branch.global_view && branch.branch_id !== profile.branch_id) {
    throw new Error('الطابعة مرتبطة بفرع آخر. اختر الفرع المرتبط بها قبل الطباعة.');
  }
  if (profile.owner && (profile.owner.tenant_slug !== owner.tenant_slug || profile.owner.device_id !== owner.device_id)) {
    throw new Error('الطابعة تابعة لمنشأة أو جهاز آخر.');
  }
  const executionUser = priorExecution._execution_user_id;
  if (executionUser != null && executionUser !== owner.user_id) throw new Error('تغيّر المستخدم قبل بدء الطباعة.');
  return {
    ...profile,
    owner: profile.owner ?? { tenant_slug: owner.tenant_slug, device_id: owner.device_id },
    _execution_user_id: executionUser ?? owner.user_id,
    _execution_branch_id: branch.branch_id,
    _execution_global_view: branch.global_view,
  } as PrinterProfile;
}

export async function assertCanManagePrinterProfiles(
  permissions: string[] = ['manage_branches', 'manage_settings'],
): Promise<PrinterOwner> {
  const owner = await getCurrentPrinterOwner();
  const { useAuthStore } = await import('@/store/authStore');
  if (!owner || !hasPermission(useAuthStore.getState().user, permissions)) {
    throw new Error('ليس لديك صلاحية إدارة إعدادات الطابعات.');
  }
  return owner;
}
