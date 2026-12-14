import { create } from 'zustand';
import type { PrintJobRecord, PrinterProfile } from '@/types/printing';
import { emptyTiming, type PrintDiagnosticState } from '@/services/printing/printDiagnostics';
import { countPrintJobs, getPrintJobs, recoverStalePrintJobs } from '@/services/printing/printQueue';
import { getPrinterProfiles } from '@/services/printing/printerProfiles';
import { getPrintDiagnostics } from '@/services/printing/printDiagnostics';
import { useBranchStore } from '@/store/branchStore';

type PrintState = {
  jobs: PrintJobRecord[];
  profiles: PrinterProfile[];
  diagnostics: PrintDiagnosticState;
  pendingCount: number;
  failedCount: number;
  refresh: () => Promise<void>;
  reset: () => void;
};

export const usePrintStore = create<PrintState>((set) => ({
  jobs: [],
  profiles: [],
  diagnostics: {
    last_error: null,
    last_error_at: null,
    last_success_at: null,
    last_profile_id: null,
    last_profile_name: null,
    last_print_path: null,
    capture_failed_reason: null,
    capture_ok_at: null,
    timing: { ...emptyTiming },
  },
  pendingCount: 0,
  failedCount: 0,
  refresh: async () => {
    try {
      const { useAuthStore } = await import('@/store/authStore');
      const authAtStart = useAuthStore.getState();
      const tenantAtStart = authAtStart.tenantSlug;
      const userAtStart = authAtStart.user?.id ?? null;
      if (!authAtStart.token || !tenantAtStart || !userAtStart) return;
      await recoverStalePrintJobs();
      const branchId = useBranchStore.getState().activeBranch?.id ?? null;
      const [jobs, profiles, diagnostics] = await Promise.all([
        getPrintJobs(),
        getPrinterProfiles(branchId),
        getPrintDiagnostics(),
      ]);
      const authNow = useAuthStore.getState();
      if (
        !authNow.token || authNow.tenantSlug !== tenantAtStart || authNow.user?.id !== userAtStart ||
        (useBranchStore.getState().activeBranch?.id ?? null) !== branchId
      ) return;
      const counts = countPrintJobs(jobs);
      set({
        jobs,
        profiles,
        diagnostics,
        pendingCount: counts.pending,
        failedCount: counts.failed,
      });
    } catch (err) {
      if (__DEV__) {
        console.warn('[printStore] refresh failed', err);
      }
    }
  },
  reset: () =>
    set({
      jobs: [],
      profiles: [],
      diagnostics: {
        last_error: null,
        last_error_at: null,
        last_success_at: null,
        last_profile_id: null,
        last_profile_name: null,
        last_print_path: null,
        capture_failed_reason: null,
        capture_ok_at: null,
        timing: { ...emptyTiming },
      },
      pendingCount: 0,
      failedCount: 0,
    }),
}));
