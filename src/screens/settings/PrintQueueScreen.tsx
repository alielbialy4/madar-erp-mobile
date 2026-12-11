import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppScreen } from '@/components/layout';
import { AppButton, AppSectionHeader, AppBadge, AppText as Text } from '@/components/ui';
import { DenseRow, MadarSurface } from '@/components/madar';
import { AppEmptyState, AppInlineAlert, useAppDialog, useToast } from '@/components/feedback';
import { getPrintJobs, getLegacyPrintJobSummaries, claimLegacyPrintJobs, retryPrintJob, cancelPrintJob, recoverStalePrintJobs, type LegacyPrintJobSummary } from '@/services/printing/printQueue';
import { printEngine } from '@/services/printing/printEngine';
import { classifyPrinterTestError } from '@/services/printing/printerTestError';
import { getPrinterProfile } from '@/services/printing/printerProfiles';
import type { PrintJobRecord } from '@/types/printing';
import { usePrintStore } from '@/store/printStore';
import { useBranchStore } from '@/store/branchStore';
import { spacing } from '@/constants/spacing';
import { useAuthStore } from '@/store/authStore';
import { hasPermission } from '@/utils/permissions';

const STATUSES: PrintJobRecord['status'][] = ['pending', 'printing', 'failed', 'printed', 'cancelled'];

function actionableError(message?: string | null): string | undefined {
  if (!message) return undefined;
  return `printerSetup.error.${classifyPrinterTestError(message)}`;
}

export function PrintQueueScreen() {
  const { t } = useTranslation();
  const dialog = useAppDialog();
  const toast = useToast();
  const refreshPrint = usePrintStore((state) => state.refresh);
  const branches = useBranchStore((state) => state.branches);
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const user = useAuthStore((state) => state.user);
  const tenantSlug = useAuthStore((state) => state.tenantSlug);
  const canRecoverLegacy = hasPermission(user, ['manage_branches', 'manage_settings']);
  const legacyReviewScope = `${tenantSlug ?? ''}:${user?.id ?? ''}`;
  const [jobs, setJobs] = useState<PrintJobRecord[]>([]);
  const [legacyJobs, setLegacyJobs] = useState<LegacyPrintJobSummary[]>([]);
  const [selectedLegacyJobs, setSelectedLegacyJobs] = useState<Set<string>>(new Set());
  const [reviewedLegacyScope, setReviewedLegacyScope] = useState('');
  const [printerNames, setPrinterNames] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    await recoverStalePrintJobs();
    const rows = await getPrintJobs();
    setJobs(rows);
    try {
      setLegacyJobs(canRecoverLegacy && reviewedLegacyScope === legacyReviewScope ? await getLegacyPrintJobSummaries(true) : []);
    } catch { setLegacyJobs([]); }
    const printerIds = [...new Set(rows.map((job) => job.printer_profile_id))];
    const printerEntries = await Promise.all(printerIds.map(async (id) => {
      try { return [id, (await getPrinterProfile(id))?.name ?? ''] as const; }
      catch { return [id, ''] as const; }
    }));
    setPrinterNames(Object.fromEntries(printerEntries));
    await refreshPrint();
  }, [canRecoverLegacy, legacyReviewScope, refreshPrint, reviewedLegacyScope]);

  React.useEffect(() => {
    const timer = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const retry = async (job: PrintJobRecord) => {
    const accepted = await dialog.confirm({
      title: t('printQueue.retryTitle'),
      message: t('printQueue.retryBody'),
      confirmLabel: t('printQueue.retryConfirm'),
      cancelLabel: t('printerSetup.cancel'),
      icon: 'print',
    });
    if (!accepted) return;
    setBusyId(job.id);
    try {
      await retryPrintJob(job.id, true);
      const profile = await getPrinterProfile(job.printer_profile_id);
      const updated = (await getPrintJobs()).find((row) => row.id === job.id);
      if (!profile || !updated) throw new Error(t('printQueue.retryError'));
      await printEngine.print(updated);
      await load();
    } catch (error) {
      const errorKey = error instanceof Error ? actionableError(error.message) : undefined;
      toast.error(errorKey ? t(errorKey) : t('printQueue.retryError'));
      await load();
    } finally {
      setBusyId(null);
    }
  };

  const cancel = async (id: string) => {
    const accepted = await dialog.confirm({
      title: t('printQueue.cancel'),
      message: t('printQueue.cancelConfirm'),
      confirmLabel: t('printQueue.cancel'),
      cancelLabel: t('printerSetup.back'),
      destructive: true,
    });
    if (!accepted) return;
    await cancelPrintJob(id);
    await load();
  };

  const recoverLegacyJobs = async () => {
    const ids = [...selectedLegacyJobs];
    if (!ids.length || !activeBranch?.id) return;
    const accepted = await dialog.confirm({
      title: t('printQueue.legacy.confirmTitle'),
      message: t('printQueue.legacy.confirmBody', { branch: activeBranch.name }),
      confirmLabel: t('printQueue.legacy.recover'),
      cancelLabel: t('printerSetup.cancel'),
      icon: 'history',
    });
    if (!accepted) return;
    try {
      const result = await claimLegacyPrintJobs(ids, String(activeBranch.id), true);
      toast.success(t('printQueue.legacy.recovered', { count: result.claimed }));
      setSelectedLegacyJobs(new Set());
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('printQueue.retryError'));
    }
  };

  const reviewLegacyJobs = async () => {
    const accepted = await dialog.confirm({
      title: t('printQueue.legacy.reviewTitle'),
      message: t('printQueue.legacy.reviewBody'),
      confirmLabel: t('printQueue.legacy.review'),
      cancelLabel: t('printerSetup.cancel'),
      icon: 'history',
    });
    if (accepted) setReviewedLegacyScope(legacyReviewScope);
  };

  return (
    <AppScreen title={t('printerManagement.queue')}>
      <AppButton title={t('printQueue.refresh')} variant="secondary" leftIcon="refresh" onPress={() => void load()} fullWidth />
      {jobs.length === 0 ? <MadarSurface><AppEmptyState title={t('printQueue.empty')} kind="no-records" /></MadarSurface> : null}
      {canRecoverLegacy && reviewedLegacyScope !== legacyReviewScope ? (
        <AppButton title={t('printQueue.legacy.review')} variant="secondary" onPress={() => void reviewLegacyJobs()} />
      ) : null}
      {canRecoverLegacy && reviewedLegacyScope === legacyReviewScope && legacyJobs.length ? (
        <MadarSurface>
          <AppSectionHeader title={t('printQueue.legacy.title')} />
          <Text>{t('printQueue.legacy.body')}</Text>
          {!activeBranch ? <AppInlineAlert tone="warning" message={t('printQueue.legacy.branchRequired')} /> : null}
          {legacyJobs.map((job, idx) => (
            <DenseRow
              key={job.id}
              primary={`${t(`printQueue.type.${job.type}`)} · ${t(`printQueue.status.${job.status}`)}`}
              secondary={Number.isNaN(Date.parse(job.created_at)) ? job.created_at : new Date(job.created_at).toLocaleString()}
              onPress={() => setSelectedLegacyJobs((current) => {
                const next = new Set(current);
                if (next.has(job.id)) next.delete(job.id); else next.add(job.id);
                return next;
              })}
              status={<AppBadge label={selectedLegacyJobs.has(job.id) ? t('printQueue.legacy.selected') : t('printQueue.legacy.quarantined')} tone={selectedLegacyJobs.has(job.id) ? 'info' : 'warning'} dot />}
              showDivider={idx < legacyJobs.length - 1}
            />
          ))}
          <AppButton title={t('printQueue.legacy.recover')} variant="secondary" onPress={() => void recoverLegacyJobs()} disabled={!activeBranch || selectedLegacyJobs.size === 0} />
        </MadarSurface>
      ) : null}
      {STATUSES.map((status) => {
        const rows = jobs.filter((job) => job.status === status);
        if (!rows.length) return null;
        return (
          <MadarSurface key={status}>
            <AppSectionHeader title={t(`printQueue.status.${status}`)} />
            {rows.map((job, idx) => {
              const branchName = job.branch_id
                ? branches.find((branch) => String(branch.id) === String(job.branch_id))?.name ?? job.branch_id
                : t('printQueue.sharedBranch');
              const createdAt = Number.isNaN(Date.parse(job.created_at)) ? job.created_at : new Date(job.created_at).toLocaleString();
              const errorKey = actionableError(job.error_message);
              const detail = errorKey ? t(errorKey) : createdAt;
              return (
                <View key={job.id} style={{ gap: spacing.xs, paddingBottom: spacing.sm }}>
                <DenseRow
                  primary={`${t(`printQueue.type.${job.type}`)} · ${job.local_order_id ?? job.server_sale_id ?? job.id.slice(0, 8)}`}
                  secondary={`${printerNames[job.printer_profile_id] || t('printQueue.unknownPrinter')} · ${branchName} · ${detail}`}
                  status={<AppBadge label={t(`printQueue.status.${job.status}`)} tone={job.status === 'failed' ? 'danger' : job.status === 'printed' ? 'success' : 'info'} dot />}
                  showDivider={idx < rows.length - 1}
                />
                {job.status === 'failed' ? <AppInlineAlert tone="warning" message={t('printQueue.retryBody')} /> : null}
                {job.status === 'failed' ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                    <AppButton title={t('printQueue.retryConfirm')} variant="secondary" size="sm" leftIcon="refresh" onPress={() => void retry(job)} loading={busyId === job.id} />
                    <AppButton title={t('printQueue.cancel')} variant="dangerGhost" size="sm" onPress={() => void cancel(job.id)} loading={busyId === job.id} />
                  </View>
                ) : job.status === 'pending' ? (
                  <AppButton title={t('printQueue.cancel')} variant="dangerGhost" size="sm" onPress={() => void cancel(job.id)} loading={busyId === job.id} />
                ) : null}
                {job.status === 'printing' ? <Text>{t('printQueue.status.printing')}</Text> : null}
              </View>
              );
            })}
          </MadarSurface>
        );
      })}
    </AppScreen>
  );
}
