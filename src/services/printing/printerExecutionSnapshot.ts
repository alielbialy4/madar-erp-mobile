export type PrinterExecutionOwner = { tenant_slug: string; device_id: string; user_id: number };
export type PrinterExecutionBranch = { branch_id: string | null; global_view: boolean };
export type PrinterExecutionSnapshot = {
  owner?: { tenant_slug?: string; device_id?: string };
  _execution_user_id?: number;
  _execution_branch_id?: string | null;
  _execution_global_view?: boolean;
};

/** Reject a stale profile before an async continuation can retarget it to a new session or branch. */
export function assertPrinterExecutionSnapshotCurrent(
  profile: PrinterExecutionSnapshot,
  owner: PrinterExecutionOwner | null,
  branch: PrinterExecutionBranch,
): void {
  if (
    !owner ||
    !profile.owner ||
    owner.tenant_slug !== profile.owner.tenant_slug ||
    owner.device_id !== profile.owner.device_id ||
    (profile._execution_user_id != null && owner.user_id !== profile._execution_user_id) ||
    (profile._execution_branch_id !== undefined && branch.branch_id !== profile._execution_branch_id) ||
    (profile._execution_global_view !== undefined && branch.global_view !== profile._execution_global_view)
  ) {
    throw new Error('تغيّر الحساب أو الفرع قبل إرسال مهمة الطباعة. راجع الإعدادات ثم أعد المحاولة.');
  }
}
