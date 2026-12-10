import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { clientDiagnosticsAPI, type ClientDiagnosticRow, type ClientDiagnosticSummary } from '@/api/clientDiagnostics';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { ResourceList } from '@/components/lists';
import { AppBadge, AppButton, AppDateRangePicker, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { DocumentHeader, EntityRow, MadarSection, MadarSurface } from '@/components/madar';
import { AppBanner, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { useColors } from '@/hooks/useColors';
import { hasPermission } from '@/utils/permissions';
import { normalizeApiError } from '@/utils/errors';
import { dateText } from '@/utils/format';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { ListParams } from '@/types/api';

const SEVERITY_OPTS = [
  { label: 'كل المستويات', value: '' },
  { label: 'حرج (Critical)', value: 'critical' },
  { label: 'خطأ (Error)', value: 'error' },
  { label: 'تحذير (Warning)', value: 'warning' },
];

const CATEGORY_OPTS = [
  { label: 'كل الفئات', value: '' },
  { label: 'الدفع والبيع (Checkout)', value: 'checkout' },
  { label: 'المزامنة (Sync)', value: 'sync' },
  { label: 'الطباعة (Print)', value: 'print' },
  { label: 'الشبكة (Network)', value: 'network' },
  { label: 'التحديث (Update)', value: 'update' },
  { label: 'انهيار (Crash)', value: 'crash' },
];

function severityTone(severity?: string | null): 'danger' | 'warning' | 'default' {
  if (severity === 'critical') return 'danger';
  if (severity === 'error') return 'danger';
  if (severity === 'warning') return 'warning';
  return 'default';
}

export function ClientDiagnosticsScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const viewMode = useBranchStore((s) => s.viewMode);
  const branches = useBranchStore((s) => s.branches);
  const isGlobalView = viewMode === 'global';
  const canView = hasPermission(user, 'view_activity_logs');
  const canManage = hasPermission(user, ['manage_settings', 'access_admin_routes']);

  const [query, setQuery] = useState('');
  const [severity, setSeverity] = useState('');
  const [category, setCategory] = useState('');
  const [branchId, setBranchId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [summary, setSummary] = useState<ClientDiagnosticSummary | null>(null);
  const [selected, setSelected] = useState<ClientDiagnosticRow | null>(null);
  const [timeline, setTimeline] = useState<ClientDiagnosticRow[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [purgeConfirm, setPurgeConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ClientDiagnosticRow | null>(null);
  const [busy, setBusy] = useState(false);

  const activeFilterCount = useMemo(
    () => [severity, category, isGlobalView ? branchId : '', fromDate, toDate].filter(Boolean).length,
    [branchId, category, fromDate, isGlobalView, severity, toDate],
  );

  const debounced = useDebouncedValue(query);
  const params = useMemo(
    () => ({
      ...(debounced ? { search: debounced } : {}),
      ...(severity ? { severity } : {}),
      ...(category ? { category } : {}),
      ...(isGlobalView && branchId ? { branch_id: branchId } : {}),
      ...(fromDate ? { from_date: fromDate } : {}),
      ...(toDate ? { to_date: toDate } : {}),
      per_page: 25,
    }),
    [branchId, category, debounced, fromDate, isGlobalView, severity, toDate],
  );

  const loader = useCallback(async (p: ListParams) => {
    const res = await clientDiagnosticsAPI.list(p);
    setSummary(res.summary ?? null);
    return res;
  }, []);

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<ClientDiagnosticRow & Record<string, unknown>>(
    loader as never,
    params,
  );
  useFocusRefresh(refresh);

  const openDetail = async (row: ClientDiagnosticRow) => {
    setSelected(row);
    setTimeline([]);
    setDetailLoading(true);
    try {
      const res = await clientDiagnosticsAPI.show(row.id);
      setSelected(res.data ?? row);
      setTimeline(Array.isArray(res.timeline) ? res.timeline : []);
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setDetailLoading(false);
    }
  };

  const handlePurgeNoise = async () => {
    setBusy(true);
    try {
      const res = await clientDiagnosticsAPI.purge({ mode: 'unimportant', confirm: true });
      const count = (res as { deleted?: number; data?: { deleted?: number } })?.deleted ?? res?.data?.deleted ?? 0;
      toast.success(`تم تنظيف ${count} سجل غير حرج`);
      setPurgeConfirm(false);
      await refresh();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteOne = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await clientDiagnosticsAPI.destroy(deleteTarget.id);
      toast.success('تم حذف السجل');
      setDeleteTarget(null);
      setSelected(null);
      await refresh();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  if (!canView) {
    return (
      <ListScreenLayout title="تشخيص الأعطال" onBack={navigation.goBack}>
        <AppBanner tone="warning" message="تتطلب هذه الشاشة صلاحية عرض سجلات النشاط." />
      </ListScreenLayout>
    );
  }

  return (
    <ListScreenLayout
      title="تشخيص وأعطال العملاء"
      subtitle="أعطال الأجهزة، المزامنة، والطباعة المرسلة للخادم"
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث بكود الدعم أو الرسالة أو الجهاز..."
      onBack={navigation.goBack}
      onRefresh={refresh}
      refreshing={refreshing}
      filters={
        <View style={styles.filterRow}>
          <View style={{ flex: 1 }}>
            <AppSelect label="المستوى" value={severity} options={SEVERITY_OPTS} onChange={setSeverity} />
          </View>
          <View style={{ flex: 1 }}>
            <AppSelect label="الفئة" value={category} options={CATEGORY_OPTS} onChange={setCategory} />
          </View>
          <AppButton
            title={activeFilterCount > 0 ? `الفترة والفرع (${activeFilterCount})` : 'الفترة والفرع'}
            variant={activeFilterCount > 0 ? 'secondary' : 'outline'}
            size="sm"
            onPress={() => setFiltersOpen(true)}
          />
        </View>
      }
      hero={{
        eyebrow: 'النظام',
        title: 'سجل تشخيص الأجهزة',
        subtitle: 'تتبع الأخطاء التقنية عبر الفروع وأجهزة نقاط البيع',
        compact: true,
        stats: [
          { label: 'الإجمالي', value: summary?.total ?? items.length },
          { label: 'حرجة', value: summary?.critical ?? 0, tone: (summary?.critical ?? 0) > 0 ? 'danger' : 'default' },
          { label: 'الأجهزة', value: summary?.affected_devices ?? 0 },
        ],
        actions: canManage ? (
          <AppButton title="تنظيف الضوضاء" size="sm" variant="outline" onPress={() => setPurgeConfirm(true)} />
        ) : undefined,
      }}
    >
      <ResourceList
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={refresh}
        onEndReached={loadMore}
        emptyTitle="لا توجد أعطال مسجلة"
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item, index }) => (
          <EntityRow
            primary={String(item.code ?? 'DIAG')}
            secondary={String(item.message ?? '—')}
            meta={[
              item.support_code ? `#${item.support_code}` : null,
              item.category,
              item.branch?.name,
              dateText(String(item.occurred_at ?? item.created_at ?? '')),
            ].filter(Boolean).join(' · ')}
            badgeLabel={String(item.severity ?? 'error')}
            badgeTone={severityTone(item.severity)}
            showDivider={index < items.length - 1}
            onPress={() => void openDetail(item)}
          />
        )}
      />

      <AppBottomSheet
        visible={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.code ?? 'تفاصيل التشخيص'}
        size="form"
      >
        {selected ? (
          <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.lg }}>
            <DocumentHeader
              title={String(selected.code ?? 'حدث تشخيصي')}
              subtitle={[selected.category, selected.source, selected.support_code ? `كود الدعم: ${selected.support_code}` : null].filter(Boolean).join(' · ')}
              meta={dateText(String(selected.occurred_at ?? selected.created_at ?? ''))}
              statusLabel={String(selected.severity ?? 'error')}
              statusTone={severityTone(selected.severity)}
            />
            <Text style={{ color: c.text, fontSize: typography.small, ...textStart }}>{selected.message}</Text>
            {selected.route ? (
              <Text style={{ color: c.textMuted, fontSize: typography.caption, ...textLtr }}>Route: {selected.route}</Text>
            ) : null}
            {selected.stack ? (
              <MadarSection title="Stack Trace">
                <MadarSurface>
                  <Text style={{ color: c.textMuted, fontSize: typography.micro, ...textLtr }}>{selected.stack.slice(0, 1200)}</Text>
                </MadarSurface>
              </MadarSection>
            ) : null}
            {detailLoading ? <AppLoadingState /> : null}
            {timeline.length > 0 ? (
              <MadarSection title={`السياق الزمني (${timeline.length})`}>
                <MadarSurface padded={false}>
                  {timeline.slice(0, 10).map((ev, idx) => (
                    <EntityRow
                      key={ev.id}
                      primary={String(ev.code ?? 'event')}
                      secondary={String(ev.message ?? '')}
                      meta={dateText(String(ev.occurred_at ?? ''))}
                      badgeLabel={String(ev.severity ?? '')}
                      badgeTone={severityTone(ev.severity)}
                      showDivider={idx < Math.min(timeline.length, 10) - 1}
                    />
                  ))}
                </MadarSurface>
              </MadarSection>
            ) : null}
            {canManage ? (
              <AppButton title="حذف السجل" variant="danger" onPress={() => setDeleteTarget(selected)} />
            ) : null}
          </ScrollView>
        ) : null}
      </AppBottomSheet>

      <ConfirmDialog
        visible={purgeConfirm}
        title="تنظيف السجلات غير الحرجة"
        message="سيتم حذف التحذيرات وسجلات الشبكة والطباعة غير الحرجة فقط."
        confirmLabel="تنظيف"
        onConfirm={() => void handlePurgeNoise()}
        onCancel={() => setPurgeConfirm(false)}
        loading={busy}
      />

      <ConfirmDialog
        visible={Boolean(deleteTarget)}
        title="حذف سجل التشخيص"
        message="حذف هذا السجل نهائياً؟"
        confirmLabel="حذف"
        onConfirm={() => void handleDeleteOne()}
        onCancel={() => setDeleteTarget(null)}
        loading={busy}
      />

      <AppBottomSheet visible={filtersOpen} onClose={() => setFiltersOpen(false)} title="تصفية سجلات التشخيص">
        <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
          {isGlobalView ? (
            <AppSelect
              label="الفرع"
              value={branchId}
              options={[
                { label: 'كل الفروع', value: '' },
                ...branches.map((b) => ({ label: b.name, value: String(b.id) })),
              ]}
              onChange={setBranchId}
            />
          ) : null}
          <AppDateRangePicker
            title="فترة السجلات"
            fromDate={fromDate}
            toDate={toDate}
            onChangeFrom={setFromDate}
            onChangeTo={setToDate}
            onApplyRange={(from, to) => {
              setFromDate(from);
              setToDate(to);
            }}
          />
          <View style={styles.filterRow}>
            <AppButton
              title="مسح الفلاتر"
              variant="outline"
              style={{ flex: 1 }}
              onPress={() => {
                setSeverity('');
                setCategory('');
                setBranchId('');
                setFromDate('');
                setToDate('');
              }}
            />
            <AppButton title="تطبيق" style={{ flex: 1 }} onPress={() => setFiltersOpen(false)} />
          </View>
        </View>
      </AppBottomSheet>
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  filterRow: {
    ...flexRow,
    gap: spacing.sm,
  },
});
