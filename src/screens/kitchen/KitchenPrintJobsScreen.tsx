import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { kitchenPrintJobsAPI, type KitchenPrintHealthReport } from '@/api/kitchenPrintJobs';
import { ListScreenLayout } from '@/components/layout';
import { AppBanner, AppEmptyState, AppErrorState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { AppBadge, AppButton, AppChip, AppSelect } from '@/components/ui';
import { DenseRow, EntityRow, MadarSection, MadarSurface, MetricBlock } from '@/components/madar';
import { ResourceList } from '@/components/lists';
import { useListResource } from '@/hooks/useListResource';
import { useBranchStore } from '@/store/branchStore';
import { extractData } from '@/utils/data';
import { asText, dateText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import type { ApiEnvelope, ListParams } from '@/types/api';

function printJobStatusLabel(status?: string | null): string {
  switch (status) {
    case 'printed':
      return 'مطبوع';
    case 'processing':
      return 'قيد المعالجة';
    case 'failed':
      return 'فشل';
    case 'cancelled':
      return 'ملغى';
    case 'pending':
      return 'معلق';
    default:
      return 'معلق';
  }
}

function printJobStatusTone(status?: string | null): 'success' | 'info' | 'danger' | 'warning' | 'neutral' {
  switch (status) {
    case 'printed':
      return 'success';
    case 'processing':
      return 'info';
    case 'failed':
      return 'danger';
    case 'cancelled':
      return 'neutral';
    default:
      return 'warning';
  }
}

function healthStatusLabel(status?: string | null): string {
  if (status === 'healthy') return 'سليم';
  if (status === 'warning') return 'تنبيه';
  if (status === 'critical') return 'حرج';
  return '—';
}

function workerStatusLabel(status?: string | null): string {
  if (status === 'online') return 'متصل';
  if (status === 'degraded') return 'أداء منخفض';
  if (status === 'offline') return 'غير متصل';
  return '—';
}

export function KitchenPrintJobsScreen({ navigation }: { navigation: any }) {
  const toast = useToast();
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const branchParam = viewMode === 'branch' ? activeBranch?.id ?? undefined : undefined;

  const [tab, setTab] = useState<'jobs' | 'health'>('jobs');
  const [status, setStatus] = useState('');
  const [onlyStuck, setOnlyStuck] = useState(false);
  const [retryId, setRetryId] = useState<string | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  const [health, setHealth] = useState<KitchenPrintHealthReport | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthError, setHealthError] = useState<string | null>(null);

  const params = useMemo(
    () => ({
      per_page: 50,
      ...(status ? { status } : {}),
      ...(onlyStuck ? { only_stuck: true } : {}),
      ...(branchParam ? { branch_id: branchParam } : {}),
    }),
    [branchParam, onlyStuck, status],
  );

  const loader = useCallback(
    (p: ListParams) =>
      kitchenPrintJobsAPI.list(p as Parameters<typeof kitchenPrintJobsAPI.list>[0]) as Promise<
        ApiEnvelope<Record<string, unknown>[]>
      >,
    [],
  );

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource(loader, params);

  const loadHealth = useCallback(async () => {
    setHealthLoading(true);
    setHealthError(null);
    try {
      const res = await kitchenPrintJobsAPI.health(branchParam ? { branch_id: branchParam } : undefined);
      setHealth(extractData<KitchenPrintHealthReport>(res) ?? null);
    } catch (err) {
      setHealthError(normalizeApiError(err).message);
    } finally {
      setHealthLoading(false);
    }
  }, [branchParam]);

  useEffect(() => {
    if (tab !== 'health') return;
    void loadHealth();
    const timer = setInterval(() => {
      void loadHealth();
    }, 15000);
    return () => clearInterval(timer);
  }, [loadHealth, tab]);

  const handleAlertAction = (kind?: string | null) => {
    if (kind === 'retry_failed') {
      void handleBulkRetry();
    } else if (kind === 'requeue_stuck') {
      void handleRequeueStuck();
    } else if (kind === 'open_station_settings') {
      navigation.navigate('KitchenStationsList');
    }
  };

  const retryJob = async () => {
    if (!retryId) return;
    setBusy(true);
    try {
      await kitchenPrintJobsAPI.retry(retryId);
      toast.success('تمت إعادة إرسال مهمة الطباعة');
      await refresh();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusy(false);
      setRetryId(null);
    }
  };

  const cancelJob = async () => {
    if (!cancelId) return;
    setBusy(true);
    try {
      await kitchenPrintJobsAPI.cancel(cancelId);
      toast.success('تم إلغاء مهمة الطباعة');
      await refresh();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusy(false);
      setCancelId(null);
    }
  };

  const handleBulkRetry = async () => {
    setBulkBusy(true);
    try {
      await kitchenPrintJobsAPI.retryFailedBulk();
      toast.success('تمت إعادة محاولة المهام الفاشلة');
      await refresh();
      if (tab === 'health') await loadHealth();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleRequeueStuck = async () => {
    setBulkBusy(true);
    try {
      await kitchenPrintJobsAPI.requeueStuckBulk();
      toast.success('تمت إعادة جدولة المهام العالقة');
      await refresh();
      await loadHealth();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <ListScreenLayout
      title="طابور طباعة المطبخ"
      subtitle="متابعة تذاكر المطبخ وصحة الطابور وإعادة إرسال المهام المتعثرة"
      noHeader
      onBack={navigation.goBack}
      onRefresh={() => {
        if (tab === 'health') void loadHealth();
        else void refresh();
      }}
      refreshing={tab === 'health' ? healthLoading : refreshing}
      filters={
        <View style={{ gap: spacing.sm }}>
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
            <AppChip label="طابور المهام" active={tab === 'jobs'} onPress={() => setTab('jobs')} />
            <AppChip label="مراقب الصحة" active={tab === 'health'} onPress={() => setTab('health')} />
          </View>
          {tab === 'jobs' ? (
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm, alignItems: 'flex-end' }}>
              <View style={{ minWidth: 160 }}>
                <AppSelect
                  label="الحالة"
                  value={status || null}
                  onChange={(v) => setStatus(v ?? '')}
                  options={[
                    { label: 'كل الحالات', value: '' },
                    { label: 'معلق', value: 'pending' },
                    { label: 'قيد المعالجة', value: 'processing' },
                    { label: 'فشل', value: 'failed' },
                    { label: 'مطبوع', value: 'printed' },
                    { label: 'ملغى', value: 'cancelled' },
                  ]}
                />
              </View>
              <AppChip
                label="العالقة فقط"
                active={onlyStuck}
                onPress={() => setOnlyStuck((v) => !v)}
              />
              <AppButton
                title="إعادة الفاشلة"
                variant="secondary"
                size="sm"
                loading={bulkBusy}
                onPress={() => void handleBulkRetry()}
              />
              <AppButton
                title="إعادة العالقة"
                variant="outline"
                size="sm"
                loading={bulkBusy}
                onPress={() => void handleRequeueStuck()}
              />
              {(status !== '' || onlyStuck) ? (
                <AppButton
                  title="إعادة ضبط"
                  variant="ghost"
                  size="sm"
                  onPress={() => {
                    setStatus('');
                    setOnlyStuck(false);
                  }}
                />
              ) : null}
            </View>
          ) : null}
        </View>
      }
      hero={{
        eyebrow: 'المطبخ',
        title: 'طابور طباعة المطبخ',
        subtitle: 'معاينة التذاكر ومراقبة صحة عمال الطباعة وإعادة جدولة المهام',
        compact: true,
        stats:
          tab === 'health' && health?.summary
            ? [
                { label: 'الحالة', value: healthStatusLabel(health.summary.status) },
                { label: 'مطبوع اليوم', value: health.summary.printed_today ?? 0 },
                { label: 'فشل', value: health.summary.failed_count ?? 0 },
              ]
            : [{ label: 'المهام', value: items.length }],
      }}
    >
      {tab === 'health' ? (
        <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xl }}>
          {healthLoading && !health ? <AppLoadingState /> : null}
          {healthError && !health ? <AppErrorState message={healthError} onRetry={() => void loadHealth()} /> : null}
          {health ? (
            <>
              <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
                <MetricBlock label="معلقة" value={String(health.summary.pending_count ?? 0)} level="B" style={{ width: '48%' }} />
                <MetricBlock label="قيد المعالجة" value={String(health.summary.processing_count ?? 0)} level="B" style={{ width: '48%' }} />
                <MetricBlock label="فاشلة" value={String(health.summary.failed_count ?? 0)} level="B" style={{ width: '48%' }} />
                <MetricBlock label="عالقة" value={String(health.summary.stuck_count ?? 0)} level="B" style={{ width: '48%' }} />
                <MetricBlock label="عمال متصلون" value={String(health.summary.online_workers ?? 0)} level="B" style={{ width: '48%' }} />
                <MetricBlock label="مطبوع اليوم" value={String(health.summary.printed_today ?? 0)} level="B" style={{ width: '48%' }} />
              </View>

              <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
                <AppButton
                  title="إعادة محاولة المهام الفاشلة"
                  variant="secondary"
                  size="sm"
                  loading={bulkBusy}
                  onPress={() => void handleBulkRetry()}
                />
                <AppButton
                  title="إعادة جدولة المهام العالقة"
                  variant="outline"
                  size="sm"
                  loading={bulkBusy}
                  onPress={() => void handleRequeueStuck()}
                />
              </View>

              {(health.alerts ?? []).length > 0 ? (
                <MadarSection title="التنبيهات">
                  <View style={{ gap: spacing.xs }}>
                    {health.alerts.map((alert) => (
                      <View key={alert.id} style={{ gap: spacing.xs }}>
                        <AppBanner
                          tone={alert.severity === 'high' ? 'danger' : 'warning'}
                          message={`${alert.title}: ${alert.message}`}
                        />
                        {alert.action?.kind ? (
                          <View style={{ ...flexRow }}>
                            <AppButton
                              title={
                                alert.action.label ||
                                (alert.action.kind === 'retry_failed'
                                  ? 'إعادة محاولة الفاشلة'
                                  : alert.action.kind === 'requeue_stuck'
                                    ? 'إعادة جدولة العالقة'
                                    : 'فتح إعدادات المحطات')
                              }
                              size="sm"
                              variant="outline"
                              loading={bulkBusy}
                              onPress={() => handleAlertAction(alert.action?.kind)}
                            />
                          </View>
                        ) : null}
                      </View>
                    ))}
                  </View>
                </MadarSection>
              ) : null}

              <MadarSection title="صحة المحطات">
                {(health.stations ?? []).length === 0 ? (
                  <AppEmptyState title="لا توجد محطات مطبخ مسجلة" />
                ) : (
                  <MadarSurface padded={false}>
                    {health.stations.map((st, idx) => (
                      <EntityRow
                        key={String(st.station?.id ?? idx)}
                        primary={st.station?.name ?? 'المحطة العامة'}
                        secondary={[
                          st.printer_name ? `طابعة: ${st.printer_name}` : 'بدون طابعة',
                          `معلق: ${st.pending_count ?? 0}`,
                          `فشل: ${st.failed_count ?? 0}`,
                          st.stuck_count ? `عالق: ${st.stuck_count}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                        meta={st.last_error ?? (st.last_success_at ? `آخر نجاح: ${dateText(st.last_success_at)}` : undefined)}
                        badgeLabel={healthStatusLabel(st.status)}
                        badgeTone={st.status === 'healthy' ? 'success' : st.status === 'warning' ? 'warning' : 'danger'}
                        showDivider={idx < health.stations.length - 1}
                      />
                    ))}
                  </MadarSurface>
                )}
              </MadarSection>

              <MadarSection title="أجهزة وعمال الطباعة">
                {(health.workers ?? []).length === 0 ? (
                  <AppEmptyState title="لا توجد أجهزة طباعة متصلة حالياً" />
                ) : (
                  <MadarSurface padded={false}>
                    {health.workers.map((w, idx) => (
                      <EntityRow
                        key={w.id}
                        primary={w.device_name || w.device_id}
                        secondary={[
                          w.platform,
                          w.current_printer_name ? `طابعة: ${w.current_printer_name}` : null,
                          w.last_seen_at ? `آخر ظهور: ${dateText(w.last_seen_at)}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                        meta={w.last_error ?? undefined}
                        badgeLabel={workerStatusLabel(w.status)}
                        badgeTone={w.status === 'online' ? 'success' : w.status === 'degraded' ? 'warning' : 'danger'}
                        showDivider={idx < health.workers.length - 1}
                      />
                    ))}
                  </MadarSurface>
                )}
              </MadarSection>
            </>
          ) : null}
        </ScrollView>
      ) : (
        <ResourceList
          data={items}
          loading={loading}
          refreshing={refreshing}
          error={error}
          onRefresh={refresh}
          onEndReached={loadMore}
          emptyTitle="لا توجد مهام طباعة"
          keyExtractor={(row, i) => String(row.id ?? i)}
          renderItem={({ item, index }) => {
            const st = String(item.status ?? 'pending');
            const isStuck = Boolean(item.is_stuck);
            const saleId = item.sale_id ? Number(item.sale_id) : null;
            const attempts = Number(item.attempts ?? 0);
            const claimedDevice = asText(item.claimed_by_device_id, '');
            const printedAt = asText(item.printed_at, '');
            const lastErr = asText(item.last_error, '');
            const metaParts = [
              attempts > 0 ? `المحاولات: ${attempts}` : null,
              claimedDevice ? `جهاز: ${claimedDevice}` : null,
              printedAt ? `طُبع: ${dateText(printedAt)}` : null,
              lastErr || null,
            ].filter(Boolean);
            return (
              <DenseRow
                primary={asText(item.printer_name, 'طابعة المطبخ')}
                secondary={[
                  asText((item.kitchen_station as Record<string, unknown>)?.name, 'المحطة العامة'),
                  dateText(asText(item.created_at, '')),
                  saleId ? `فاتورة #${saleId}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                meta={metaParts.join(' · ') || undefined}
                status={
                  <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
                    {isStuck ? <AppBadge label="عالقة" tone="danger" /> : null}
                    <AppBadge label={printJobStatusLabel(st)} tone={printJobStatusTone(st)} />
                  </View>
                }
                trailing={
                  <View style={{ ...flexRow, gap: spacing.xs }}>
                    {(st === 'failed' || st === 'cancelled') ? (
                      <AppButton
                        title="إعادة"
                        size="sm"
                        variant="outline"
                        onPress={() => setRetryId(String(item.id))}
                      />
                    ) : null}
                    {st === 'pending' ? (
                      <AppButton
                        title="إلغاء"
                        size="sm"
                        variant="ghost"
                        onPress={() => setCancelId(String(item.id))}
                      />
                    ) : null}
                  </View>
                }
                onPress={
                  saleId ? () => navigation.navigate('KitchenTicketPreview', { id: saleId }) : undefined
                }
                showDivider={index < items.length - 1}
              />
            );
          }}
        />
      )}

      <ConfirmDialog
        visible={retryId !== null}
        title="إعادة محاولة الطباعة"
        message="إعادة إرسال مهمة الطباعة إلى الطابور؟"
        confirmLabel="إعادة"
        onConfirm={() => void retryJob()}
        onCancel={() => setRetryId(null)}
        loading={busy}
      />

      <ConfirmDialog
        visible={cancelId !== null}
        title="إلغاء مهمة الطباعة"
        message="هل أنت متأكد من إلغاء مهمة الطباعة المعلقة؟"
        confirmLabel="إلغاء المهمة"
        onConfirm={() => void cancelJob()}
        onCancel={() => setCancelId(null)}
        loading={busy}
      />
    </ListScreenLayout>
  );
}
