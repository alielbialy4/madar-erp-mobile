import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  clientDiagnosticsAPI,
  type ClientDiagnosticRow,
  type ClientDiagnosticSummary,
} from '@/api/clientDiagnostics';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { ResourceList } from '@/components/lists';
import { AppBadge, AppButton, AppChip, AppDateRangePicker, AppIcon, AppInput, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { DenseRow, DocumentHeader, EntityRow, MadarSection, MadarSurface } from '@/components/madar';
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
import { controlHeight, radius, spacing } from '@/constants/spacing';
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
    typeof meta.method === 'string' ? `\u2066${meta.method}\u2069` : null,
    typeof meta.endpoint === 'string' ? `\u2066${meta.endpoint}\u2069` : null,
    typeof meta.http_status === 'number' && meta.http_status > 0 ? `\u2066HTTP ${meta.http_status}\u2069` : null,
    typeof meta.phase === 'string' ? `مرحلة: ${meta.phase}` : null,
    event.client_uuid ? `عملية: \u2066${event.client_uuid.slice(0, 8)}\u2069` : null,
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
        <View style={{ gap: spacing.sm }}>
          <View style={styles.filterRow}>
            <View style={{ flex: 1, minWidth: 150 }}>
              <AppSelect label="المستوى" value={severity} options={SEVERITY_OPTS} onChange={setSeverity} />
            </View>
            <View style={{ flex: 1, minWidth: 150 }}>
              <AppSelect label="الفئة" value={category} options={CATEGORY_OPTS} onChange={setCategory} />
            </View>
            <View style={styles.filterButtonSlot}>
              <AppButton
                title={activeFilterCount > 0 ? `فلاتر متقدمة (\u2066${activeFilterCount}\u2069)` : 'فلاتر متقدمة'}
                variant="secondary"
                leftIcon="tune"
                onPress={() => setFiltersOpen(true)}
              />
            </View>
            {(activeFilterCount > 0 || supportCode.trim() !== '') ? (
              <View style={styles.filterButtonSlot}>
                <AppButton title="إعادة ضبط" variant="ghost" onPress={resetAllFilters} />
              </View>
            ) : null}
          </View>
          {(summary?.top_codes ?? []).length > 0 ? (
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
              {(summary?.top_codes ?? []).slice(0, 6).map((tc) => (
                <AppChip
                  key={tc.code}
                  label={`\u2066${tc.code} (${tc.count})\u2069`}
                  active={codeFilter.trim() === tc.code}
                  onPress={() => setCodeFilter((cur) => (cur.trim() === tc.code ? '' : tc.code))}
                />
              ))}
            </View>
          ) : null}
          {canManage && items.length > 0 ? (
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs + 2 }}>
              {selectedIds.length > 0 ? (
                <>
                  <AppButton
                    title={`حذف المحدد (\u2066${selectedIds.length}\u2069)`}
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
                  variant="secondary"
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
            variant="secondary"
            leftIcon="delete-sweep"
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
          const tone = severityTone(item.severity);
          const iconName = tone === 'danger' ? 'error-outline' : tone === 'warning' ? 'warning-amber' : 'info-outline';
          const iconColor = tone === 'danger' ? c.danger : tone === 'warning' ? c.warning : c.info;

          return (
            <DenseRow
              selected={isChecked}
              showDivider={index < items.length - 1}
              leading={
                <View style={styles.leadingCluster}>
                  {canManage ? (
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: isChecked }}
                      hitSlop={8}
                      onPress={(e) => {
                        e.stopPropagation?.();
                        toggleSelectRow(item.id);
                      }}
                      style={[
                        styles.checkBox,
                        {
                          borderColor: isChecked ? c.accent : c.border,
                          backgroundColor: isChecked ? c.accent : c.surface,
                        },
                      ]}
                    >
                      {isChecked ? <AppIcon name="check" size={13} color={c.onPrimary} weight="bold" /> : null}
                    </Pressable>
                  ) : null}
                  <View
                    style={[
                      styles.iconWell,
                      { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle },
                    ]}
                  >
                    <AppIcon name={iconName} size={18} color={iconColor} weight="duotone" />
                  </View>
                </View>
              }
              primary={`\u2066${String(item.code ?? 'DIAG')}\u2069`}
              secondary={String(item.message ?? '—')}
              meta={[
                item.support_code ? `\u2066#${item.support_code}\u2069` : null,
                categoryLabel(item.category),
                sourceLabel(item.source),
                item.online === false ? 'غير متصل' : item.online === true ? 'متصل' : null,
                item.branch?.name ? `\u2068${item.branch.name}\u2069` : null,
                ...ctxTokens,
                dateText(String(item.occurred_at ?? item.created_at ?? '')),
              ]
                .filter(Boolean)
                .join(' · ')}
              status={<AppBadge label={severityLabel(item.severity)} tone={tone} dot />}
              onPress={() => void openDetail(item)}
            />
          );
        }}
      />

      <AppBottomSheet
        visible={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.code ?? 'تفاصيل التشخيص'}
        size="form"
        footer={
          selected ? (
            <View style={{ ...flexRow, gap: spacing.sm }}>
              <AppButton title="إغلاق" variant="secondary" style={{ flex: 1 }} onPress={() => setSelected(null)} />
              {canManage ? (
                <AppButton
                  title="حذف السجل"
                  variant="danger"
                  style={{ flex: 1 }}
                  onPress={() => setDeleteTarget(selected)}
                />
              ) : null}
            </View>
          ) : undefined
        }
      >
        {selected ? (
          <View style={{ gap: spacing.md }}>
            <DocumentHeader
              title={`\u2066${String(selected.code ?? 'حدث تشخيصي')}\u2069`}
              subtitle={[
                categoryLabel(selected.category),
                sourceLabel(selected.source),
                selected.support_code ? `كود الدعم: \u2066${selected.support_code}\u2069` : null,
                selected.device_id ? `جهاز: \u2066${selected.device_id}\u2069` : null,
                selected.client_version ? `إصدار: \u2066${selected.client_version}\u2069` : null,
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
                Route: {selected.route}
              </Text>
            ) : null}
            {selected.stack ? (
              <MadarSection title="تتبع المكدس التقني">
                <MadarSurface>
                  <Text translate={false} style={{ color: c.textMuted, fontSize: typography.micro, ...textLtr }}>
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
                      primary={`\u2066${String(ev.code ?? 'حدث')}\u2069`}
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
          </View>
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
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="مسح الكل"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={resetAllFilters}
            />
            <AppButton title="تطبيق" style={{ flex: 1.4 }} onPress={() => setFiltersOpen(false)} />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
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
        </View>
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
  filterButtonSlot: {
    minHeight: controlHeight.input,
    justifyContent: 'center',
  },
  leadingCluster: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
  },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWell: {
    width: 38,
    height: 38,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
