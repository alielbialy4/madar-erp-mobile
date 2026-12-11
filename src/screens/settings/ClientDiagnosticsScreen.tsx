import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  clientDiagnosticsAPI,
  type ClientDiagnosticRow,
  type ClientDiagnosticSummary,
} from '@/api/clientDiagnostics';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { ResourceList } from '@/components/lists';
import { AppBadge, AppButton, AppChip, AppDateRangePicker, AppInput, AppSelect } from '@/components/ui';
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
  { label: 'حرج', value: 'critical' },
  { label: 'خطأ', value: 'error' },
  { label: 'تحذير', value: 'warning' },
];

const CATEGORY_OPTS = [
  { label: 'كل الفئات', value: '' },
  { label: 'الدفع والبيع', value: 'checkout' },
  { label: 'المزامنة', value: 'sync' },
  { label: 'الطباعة', value: 'print' },
  { label: 'الشبكة', value: 'network' },
  { label: 'التحديث', value: 'update' },
  { label: 'انهيار', value: 'crash' },
];

const SOURCE_OPTS = [
  { label: 'كل المصادر', value: '' },
  { label: 'تطبيق الجوال', value: 'mobile' },
  { label: 'واجهة الويب', value: 'web' },
  { label: 'نقطة البيع', value: 'pos' },
];

const ONLINE_OPTS = [
  { label: 'الكل (متصل وغير متصل)', value: '' },
  { label: 'متصل بالشبكة', value: '1' },
  { label: 'غير متصل (أوفلاين)', value: '0' },
];

const SEVERITY_LABELS_AR: Record<string, string> = {
  critical: 'حرج',
  error: 'خطأ',
  warning: 'تحذير',
  info: 'معلومة',
};

const CATEGORY_LABELS_AR: Record<string, string> = {
  checkout: 'الدفع والبيع',
  sync: 'المزامنة',
  print: 'الطباعة',
  network: 'الشبكة',
  update: 'التحديث',
  crash: 'انهيار',
};

const SOURCE_LABELS_AR: Record<string, string> = {
  mobile: 'الجوال',
  web: 'الويب',
  pos: 'نقطة البيع',
};

function severityLabel(severity?: string | null): string {
  const key = String(severity ?? 'error').toLowerCase();
  return SEVERITY_LABELS_AR[key] ?? 'خطأ';
}

function categoryLabel(cat?: string | null): string | null {
  if (!cat) return null;
  return CATEGORY_LABELS_AR[cat.toLowerCase()] ?? cat;
}

function sourceLabel(src?: string | null): string | null {
  if (!src) return null;
  return SOURCE_LABELS_AR[src.toLowerCase()] ?? src;
}

function severityTone(severity?: string | null): 'danger' | 'warning' | 'default' {
  if (severity === 'critical') return 'danger';
  if (severity === 'error') return 'danger';
  if (severity === 'warning') return 'warning';
  return 'default';
}

function diagnosticContextTokens(event: ClientDiagnosticRow): string[] {
  const meta = (event.metadata && typeof event.metadata === 'object' ? event.metadata : {}) as Record<
    string,
    unknown
  >;
  return [
    typeof meta.method === 'string' ? meta.method : null,
    typeof meta.endpoint === 'string' ? meta.endpoint : null,
    typeof meta.http_status === 'number' && meta.http_status > 0 ? `HTTP ${meta.http_status}` : null,
    typeof meta.phase === 'string' ? `مرحلة: ${meta.phase}` : null,
    event.client_uuid ? `عملية: ${event.client_uuid.slice(0, 8)}` : null,
  ].filter((v): v is string => Boolean(v));
}

export function ClientDiagnosticsScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const viewMode = useBranchStore((s) => s.viewMode);
  const branches = useBranchStore((s) => s.branches);
  const isGlobalView = viewMode === 'global';
  const canView = hasPermission(user, ['view_activity_logs', 'access_admin_routes']);
  const canManage = hasPermission(user, 'access_admin_routes');

  const [supportCode, setSupportCode] = useState('');
  const [codeFilter, setCodeFilter] = useState('');
  const [deviceId, setDeviceId] = useState('');
  const [clientVersion, setClientVersion] = useState('');
  const [source, setSource] = useState('');
  const [online, setOnline] = useState('');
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
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [purgeMode, setPurgeMode] = useState<'unimportant' | 'filtered' | 'selected' | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ClientDiagnosticRow | null>(null);
  const [busy, setBusy] = useState(false);

  const activeFilterCount = useMemo(
    () =>
      [
        codeFilter.trim(),
        deviceId.trim(),
        clientVersion.trim(),
        source,
        online,
        severity,
        category,
        isGlobalView ? branchId : '',
        fromDate,
        toDate,
      ].filter(Boolean).length,
    [branchId, category, clientVersion, codeFilter, deviceId, fromDate, isGlobalView, online, severity, source, toDate],
  );

  const debouncedSupportCode = useDebouncedValue(supportCode);
  const filterPayload = useMemo(
    () => ({
      ...(debouncedSupportCode.trim() ? { support_code: debouncedSupportCode.trim().replace(/^#/, '') } : {}),
      ...(codeFilter.trim() ? { code: codeFilter.trim() } : {}),
      ...(deviceId.trim() ? { device_id: deviceId.trim() } : {}),
      ...(clientVersion.trim() ? { client_version: clientVersion.trim() } : {}),
      ...(source ? { source } : {}),
      ...(online !== '' ? { online } : {}),
      ...(severity ? { severity } : {}),
      ...(category ? { category } : {}),
      ...(isGlobalView && branchId ? { branch_id: branchId } : {}),
      ...(fromDate ? { from_date: fromDate } : {}),
      ...(toDate ? { to_date: toDate } : {}),
    }),
    [
      branchId,
      category,
      clientVersion,
      codeFilter,
      debouncedSupportCode,
      deviceId,
      fromDate,
      isGlobalView,
      online,
      severity,
      source,
      toDate,
    ],
  );

  const params = useMemo(
    () => ({
      ...filterPayload,
      per_page: 25,
    }),
    [filterPayload],
  );

  const loader = useCallback(async (p: ListParams) => {
    const res = await clientDiagnosticsAPI.list(p);
    setSummary(res.summary ?? null);
    setSelectedIds([]);
    return res;
  }, []);

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<
    ClientDiagnosticRow & Record<string, unknown>
  >(loader as never, params);
  useFocusRefresh(refresh);

  const resetAllFilters = () => {
    setSupportCode('');
    setCodeFilter('');
    setDeviceId('');
    setClientVersion('');
    setSource('');
    setOnline('');
    setSeverity('');
    setCategory('');
    setBranchId('');
    setFromDate('');
    setToDate('');
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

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

  const handlePurge = async () => {
    if (!purgeMode) return;
    setBusy(true);
    try {
      const payload =
        purgeMode === 'selected'
          ? { mode: 'selected' as const, confirm: true as const, ids: selectedIds }
          : purgeMode === 'filtered'
            ? { mode: 'filtered' as const, confirm: true as const, ...filterPayload }
            : { mode: 'unimportant' as const, confirm: true as const };
      const res = await clientDiagnosticsAPI.purge(payload);
      const count =
        (res as { deleted?: number; data?: { deleted?: number } })?.deleted ?? res?.data?.deleted ?? 0;
      toast.success(`تم حذف ${count} سجل تشخيصي`);
      setPurgeMode(null);
      setSelectedIds([]);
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
      searchValue={supportCode}
      onSearchChange={setSupportCode}
      searchPlaceholder="بحث بكود الدعم (Support Code)..."
      onBack={navigation.goBack}
      onRefresh={refresh}
      refreshing={refreshing}
      filters={
        <View style={{ gap: spacing.xs }}>
          <View style={styles.filterRow}>
            <View style={{ flex: 1, minWidth: 130 }}>
              <AppSelect label="المستوى" value={severity} options={SEVERITY_OPTS} onChange={setSeverity} />
            </View>
            <View style={{ flex: 1, minWidth: 130 }}>
              <AppSelect label="الفئة" value={category} options={CATEGORY_OPTS} onChange={setCategory} />
            </View>
            <AppButton
              title={activeFilterCount > 0 ? `فلاتر متقدمة (${activeFilterCount})` : 'فلاتر متقدمة'}
              variant={activeFilterCount > 0 ? 'secondary' : 'outline'}
              size="sm"
              onPress={() => setFiltersOpen(true)}
            />
            {(activeFilterCount > 0 || supportCode.trim() !== '') ? (
              <AppButton title="إعادة ضبط" variant="ghost" size="sm" onPress={resetAllFilters} />
            ) : null}
          </View>
          {(summary?.top_codes ?? []).length > 0 ? (
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
              {(summary?.top_codes ?? []).slice(0, 6).map((tc) => (
                <AppChip
                  key={tc.code}
                  label={`${tc.code} (${tc.count})`}
                  active={codeFilter.trim() === tc.code}
                  onPress={() => setCodeFilter((cur) => (cur.trim() === tc.code ? '' : tc.code))}
                />
              ))}
            </View>
          ) : null}
          {canManage && items.length > 0 ? (
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
              {selectedIds.length > 0 ? (
                <>
                  <AppButton
                    title={`حذف المحدد (${selectedIds.length})`}
                    variant="danger"
                    size="sm"
                    onPress={() => setPurgeMode('selected')}
                  />
                  <AppButton
                    title="إلغاء التحديد"
                    variant="ghost"
                    size="sm"
                    onPress={() => setSelectedIds([])}
                  />
                </>
              ) : null}
              {(activeFilterCount > 0 || supportCode.trim() !== '') ? (
                <AppButton
                  title="حذف المطابق للفلتر"
                  variant="outline"
                  size="sm"
                  onPress={() => setPurgeMode('filtered')}
                />
              ) : null}
            </View>
          ) : null}
        </View>
      }
      hero={{
        eyebrow: 'النظام',
        title: 'سجل تشخيص الأجهزة',
        subtitle: 'تتبع الأخطاء التقنية عبر الفروع وأجهزة نقاط البيع',
        compact: true,
        stats: [
          { label: 'الإجمالي', value: summary?.total ?? items.length },
          {
            label: 'حرجة',
            value: summary?.critical ?? 0,
            tone: (summary?.critical ?? 0) > 0 ? 'danger' : 'default',
          },
          { label: 'الأجهزة', value: summary?.affected_devices ?? 0 },
        ],
        actions: canManage ? (
          <AppButton
            title="تنظيف الضوضاء"
            size="sm"
            variant="outline"
            onPress={() => setPurgeMode('unimportant')}
          />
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
        renderItem={({ item, index }) => {
          const isChecked = selectedIds.includes(item.id);
          const ctxTokens = diagnosticContextTokens(item);
          return (
            <View style={{ ...flexRow, alignItems: 'center', gap: spacing.xs }}>
              {canManage ? (
                <Pressable
                  onPress={() => toggleSelectRow(item.id)}
                  style={{
                    width: 22,
                    height: 22,
                    marginStart: spacing.sm,
                    borderRadius: 6,
                    borderWidth: 2,
                    borderColor: isChecked ? c.primary : c.border,
                    backgroundColor: isChecked ? c.primary : 'transparent',
                  }}
                />
              ) : null}
              <View style={{ flex: 1 }}>
                <EntityRow
                  primary={String(item.code ?? 'DIAG')}
                  secondary={String(item.message ?? '—')}
                  meta={[
                    item.support_code ? `#${item.support_code}` : null,
                    categoryLabel(item.category),
                    sourceLabel(item.source),
                    item.online === false ? 'غير متصل' : item.online === true ? 'متصل' : null,
                    item.branch?.name,
                    ...ctxTokens,
                    dateText(String(item.occurred_at ?? item.created_at ?? '')),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  badgeLabel={severityLabel(item.severity)}
                  badgeTone={severityTone(item.severity)}
                  showDivider={index < items.length - 1}
                  onPress={() => void openDetail(item)}
                />
              </View>
            </View>
          );
        }}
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
              subtitle={[
                categoryLabel(selected.category),
                sourceLabel(selected.source),
                selected.support_code ? `كود الدعم: ${selected.support_code}` : null,
                selected.device_id ? `جهاز: ${selected.device_id}` : null,
                selected.client_version ? `إصدار: ${selected.client_version}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              meta={dateText(String(selected.occurred_at ?? selected.created_at ?? ''))}
              statusLabel={severityLabel(selected.severity)}
              statusTone={severityTone(selected.severity)}
            />
            <Text style={{ color: c.text, fontSize: typography.small, ...textStart }}>{selected.message}</Text>
            {diagnosticContextTokens(selected).length > 0 ? (
              <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
                {diagnosticContextTokens(selected).map((tok, i) => (
                  <AppBadge key={`${tok}-${i}`} label={tok} tone="neutral" />
                ))}
              </View>
            ) : null}
            {selected.route ? (
              <Text style={{ color: c.textMuted, fontSize: typography.caption, ...textLtr }}>
                المسار: {selected.route}
              </Text>
            ) : null}
            {selected.stack ? (
              <MadarSection title="تتبع المكدس التقني">
                <MadarSurface>
                  <Text style={{ color: c.textMuted, fontSize: typography.micro, ...textLtr }}>
                    {selected.stack.slice(0, 1400)}
                  </Text>
                </MadarSurface>
              </MadarSection>
            ) : null}
            {detailLoading ? <AppLoadingState /> : null}
            {timeline.length > 0 ? (
              <MadarSection title={`السياق الزمني (${timeline.length})`}>
                <MadarSurface padded={false}>
                  {timeline.slice(0, 12).map((ev, idx) => (
                    <EntityRow
                      key={ev.id}
                      primary={String(ev.code ?? 'حدث')}
                      secondary={String(ev.message ?? '')}
                      meta={dateText(String(ev.occurred_at ?? ''))}
                      badgeLabel={severityLabel(ev.severity)}
                      badgeTone={severityTone(ev.severity)}
                      showDivider={idx < Math.min(timeline.length, 12) - 1}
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
        visible={purgeMode !== null}
        title={
          purgeMode === 'selected'
            ? `حذف السجلات المحددة (${selectedIds.length})`
            : purgeMode === 'filtered'
              ? 'حذف السجلات المطابقة للفلتر'
              : 'تنظيف السجلات غير الحرجة'
        }
        message={
          purgeMode === 'selected'
            ? 'سيتم حذف السجلات المحددة نهائياً.'
            : purgeMode === 'filtered'
              ? 'سيتم حذف جميع سجلات التشخيص المطابقة للفلاتر الحالية نهائياً.'
              : 'سيتم حذف التحذيرات وسجلات الشبكة والطباعة غير الحرجة المتكررة فقط.'
        }
        confirmLabel="حذف وتنظيف"
        onConfirm={() => void handlePurge()}
        onCancel={() => setPurgeMode(null)}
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

      <AppBottomSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="تصفية سجلات التشخيص"
        size="form"
      >
        <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.md }}>
          <AppInput
            label="كود الخطأ (Code)"
            value={codeFilter}
            onChangeText={setCodeFilter}
            placeholder="مثال: PRINT_TCP_TIMEOUT"
            autoCapitalize="none"
          />
          <AppInput
            label="معرّف الجهاز (Device ID)"
            value={deviceId}
            onChangeText={setDeviceId}
            autoCapitalize="none"
          />
          <AppInput
            label="إصدار التطبيق (Client Version)"
            value={clientVersion}
            onChangeText={setClientVersion}
            autoCapitalize="none"
          />
          <AppSelect label="المصدر" value={source} options={SOURCE_OPTS} onChange={setSource} />
          <AppSelect label="حالة الاتصال" value={online} options={ONLINE_OPTS} onChange={setOnline} />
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
              title="مسح الكل"
              variant="outline"
              style={{ flex: 1 }}
              onPress={resetAllFilters}
            />
            <AppButton title="تطبيق" style={{ flex: 1 }} onPress={() => setFiltersOpen(false)} />
          </View>
        </ScrollView>
      </AppBottomSheet>
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  filterRow: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
});
