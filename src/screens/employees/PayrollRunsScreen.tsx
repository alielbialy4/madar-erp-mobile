import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { hrAPI, type PayrollRun } from '@/api/hr';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBanner, useToast } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { AppBadge } from '@/components/ui/AppBadge';
import { AppButton, AppChip, AppIcon, AppInput, AppSelect } from '@/components/ui';
import type { SelectOption } from '@/components/ui/AppSelect';
import { FinancialRow } from '@/components/madar';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { extractArray } from '@/utils/data';
import { normalizeCurrencyLabel, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { hasPermission } from '@/utils/permissions';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';

const MONTH_NAMES_AR = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];

function formatPayrollPeriod(year: number | string, month: number | string): string {
  const m = Number(month);
  const ym = `\u2066${year}-${String(month).padStart(2, '0')}\u2069`;
  if (m >= 1 && m <= 12) {
    return `مسير رواتب ${MONTH_NAMES_AR[m - 1]} ${year} (${ym})`;
  }
  return `مسير رواتب ${ym}`;
}

const statusLabel = (status: string) =>
  ({ draft: 'مسودة', approved: 'معتمد', partially_paid: 'مدفوع جزئياً', paid: 'مدفوع', cancelled: 'ملغي' })[status] ??
  status;

const statusTone = (status: string): 'success' | 'warning' | 'info' | 'danger' | 'neutral' => {
  if (status === 'paid') return 'success';
  if (status === 'approved') return 'info';
  if (status === 'cancelled') return 'danger';
  if (status === 'draft' || status === 'partially_paid') return 'warning';
  return 'neutral';
};

export function PayrollRunsScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const toast = useToast();
  const user = useAuthStore((state) => state.user);
  const branches = useBranchStore((state) => state.branches);
  const viewMode = useBranchStore((state) => state.viewMode);
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const canView = hasPermission(user, ['view_payroll', 'manage_payroll']);
  const canManage = hasPermission(user, 'manage_payroll');
  const isBranchView = viewMode === 'branch';
  const currencyLabel = normalizeCurrencyLabel(
    (activeBranch?.settings as Record<string, unknown> | null | undefined)?.currency as string | undefined,
  );

  const now = new Date();
  const [items, setItems] = useState<PayrollRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [filterBranchId, setFilterBranchId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [generateOpen, setGenerateOpen] = useState(false);
  const [generateScope, setGenerateScope] = useState<'branch' | 'company'>('branch');
  const [generateBranchId, setGenerateBranchId] = useState('');
  const [year, setYear] = useState(String(now.getFullYear()));
  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const branchOptions = useMemo<SelectOption[]>(
    () => branches.map((b) => ({ label: b.name, value: String(b.id) })),
    [branches],
  );
  const filterBranchOptions = useMemo<SelectOption[]>(
    () => [{ label: 'كل الفروع', value: '' }, ...branchOptions],
    [branchOptions],
  );

  useEffect(() => {
    if (isBranchView && activeBranch?.id) {
      setFilterBranchId(String(activeBranch.id));
      setGenerateBranchId(String(activeBranch.id));
    } else if (!isBranchView && !generateBranchId && branches.length > 0) {
      setGenerateBranchId(String(branches[0].id));
    }
  }, [isBranchView, activeBranch, branches, generateBranchId]);

  const load = useCallback(
    async (asRefresh = false) => {
      if (!canView) return;
      if (asRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await hrAPI.payroll.list({
          branch_id: (isBranchView ? activeBranch?.id : filterBranchId) || undefined,
          ...(statusFilter ? { status: statusFilter } : {}),
          limit: 30,
        });
        setItems(extractArray<PayrollRun>(res));
      } catch (err) {
        setError(normalizeApiError(err).message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeBranch?.id, canView, filterBranchId, isBranchView, statusFilter],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const generate = async () => {
    const effectiveScope: 'branch' | 'company' = isBranchView ? 'branch' : generateScope;
    const branchForRun = isBranchView ? String(activeBranch?.id ?? '') : generateBranchId;
    if (effectiveScope === 'branch' && !branchForRun) return;
    setBusy(true);
    try {
      const res = await hrAPI.payroll.create({
        scope: effectiveScope,
        ...(effectiveScope === 'branch' ? { branch_id: branchForRun } : {}),
        year: Number(year),
        month: Number(month),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      toast.success('تم إنشاء مسير الرواتب');
      setGenerateOpen(false);
      setNotes('');
      await load();
      if (res.data?.id) navigation.navigate('PayrollRunDetail', { id: res.data.id });
    } catch (err) {
      const message = normalizeApiError(err).message;
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  if (!canView) {
    return (
      <ListScreenLayout title="مسيرات الرواتب" subtitle="إدارة رواتب العاملين">
        <AppBanner tone="warning" message="تتطلب هذه الشاشة صلاحية عرض أو إدارة الرواتب." />
      </ListScreenLayout>
    );
  }

  return (
    <ListScreenLayout
      title="مسيرات الرواتب"
      subtitle="إنشاء واعتماد وصرف رواتب العاملين الشهرية"
      onBack={navigation.goBack}
      onRefresh={() => void load(true)}
      refreshing={refreshing}
      fab={canManage ? { label: 'مسير جديد', icon: 'add', onPress: () => setGenerateOpen(true) } : undefined}
      hero={{
        eyebrow: 'الموارد البشرية',
        title: 'مسيرات الرواتب',
        subtitle: 'مسيرات شهرية معتمدة لكل فرع أو للشركة بالكامل',
        stats: [
          { label: 'المعروض', value: numberText(items.length) },
          { label: 'مدفوع', value: numberText(items.filter((it) => it.status === 'paid').length), tone: 'success' },
          { label: 'قيد المعالجة', value: numberText(items.filter((it) => it.status !== 'paid' && it.status !== 'cancelled').length), tone: 'warning' },
        ],
        actions: canManage ? (
          <AppButton title="مسير جديد" leftIcon="add" size="sm" onPress={() => setGenerateOpen(true)} />
        ) : undefined,
        compact: true,
      }}
      filters={
        <View style={{ gap: spacing.xs }}>
          {!isBranchView ? (
            <AppSelect label="الفرع" value={filterBranchId} options={filterBranchOptions} onChange={setFilterBranchId} />
          ) : null}
          <View style={styles.chipRow}>
            <AppChip label="كل الحالات" active={statusFilter === ''} onPress={() => setStatusFilter('')} />
            <AppChip label="مسودة" active={statusFilter === 'draft'} onPress={() => setStatusFilter((s) => (s === 'draft' ? '' : 'draft'))} />
            <AppChip label="معتمد" active={statusFilter === 'approved'} onPress={() => setStatusFilter((s) => (s === 'approved' ? '' : 'approved'))} />
            <AppChip label="مدفوع جزئياً" active={statusFilter === 'partially_paid'} onPress={() => setStatusFilter((s) => (s === 'partially_paid' ? '' : 'partially_paid'))} />
            <AppChip label="مدفوع" active={statusFilter === 'paid'} onPress={() => setStatusFilter((s) => (s === 'paid' ? '' : 'paid'))} />
            <AppChip label="ملغي" active={statusFilter === 'cancelled'} onPress={() => setStatusFilter((s) => (s === 'cancelled' ? '' : 'cancelled'))} />
            {(!isBranchView && filterBranchId) || statusFilter ? (
              <AppButton
                title="مسح"
                size="sm"
                variant="ghost"
                leftIcon="close"
                onPress={() => {
                  if (!isBranchView) setFilterBranchId('');
                  setStatusFilter('');
                }}
              />
            ) : null}
          </View>
        </View>
      }
    >
      {error ? <AppBanner tone="danger" message={error} /> : null}

      <ResourceList
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={() => void load(true)}
        emptyTitle="لا توجد مسيرات رواتب"
        emptyCtaLabel={canManage ? 'مسير جديد' : undefined}
        onEmptyCta={canManage ? () => setGenerateOpen(true) : undefined}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => {
          const isPaid = item.status === 'paid';
          const isCancelled = item.status === 'cancelled';
          return (
            <FinancialRow
              leading={(
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: radius.md,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: isPaid ? c.softSuccess : isCancelled ? c.softDanger : c.softInfo,
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: isPaid ? c.softSuccessBorder : isCancelled ? c.softDangerBorder : c.softInfoBorder,
                  }}
                >
                  <AppIcon
                    name="payments"
                    size={18}
                    color={isPaid ? c.success : isCancelled ? c.danger : c.info}
                  />
                </View>
              )}
              primary={formatPayrollPeriod(item.year, item.month)}
              secondary={item.scope === 'company' ? 'الشركة بالكامل (كل الفروع)' : (item.branch?.name ?? 'فرع')}
              amount={Number(item.total_net ?? 0)}
              currency={currencyLabel}
              status={<AppBadge label={statusLabel(item.status)} tone={statusTone(item.status)} />}
              onPress={() => navigation.navigate('PayrollRunDetail', { id: item.id })}
            />
          );
        }}
      />

      <AppBottomSheet
        visible={generateOpen}
        onClose={() => setGenerateOpen(false)}
        title="إنشاء مسير رواتب"
        size="form"
        footer={(
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton title="إلغاء" variant="secondary" style={{ flex: 1 }} onPress={() => setGenerateOpen(false)} disabled={busy} />
            <AppButton
              title="إنشاء المسير"
              style={{ flex: 2 }}
              onPress={() => void generate()}
              disabled={
                busy ||
                ((isBranchView || generateScope === 'branch') &&
                  !(isBranchView ? activeBranch?.id : generateBranchId))
              }
              loading={busy}
            />
          </View>
        )}
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.xs }}>
          <AppBanner tone="info" message="سيتم تجميع الحضور والتسويات وعمولات الشهر في مسير رواتب للنطاق المحدد." />
          {!isBranchView ? (
            <AppSelect
              label="نطاق المسير"
              value={generateScope}
              options={[
                { label: 'فرع محدد', value: 'branch' },
                { label: 'على مستوى الشركة (كل الفروع)', value: 'company' },
              ]}
              onChange={(val) => setGenerateScope((val as 'branch' | 'company') || 'branch')}
            />
          ) : null}
          {!isBranchView && generateScope === 'branch' ? (
            <AppSelect
              label="الفرع"
              value={generateBranchId}
              options={branchOptions}
              onChange={setGenerateBranchId}
              required
            />
          ) : null}
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <AppInput label="السنة" value={year} onChangeText={setYear} keyboardType="number-pad" required />
            </View>
            <View style={{ flex: 1 }}>
              <AppInput label="الشهر (1-12)" value={month} onChangeText={setMonth} keyboardType="number-pad" required />
            </View>
          </View>
          <AppInput label="ملاحظات (اختياري)" value={notes} onChangeText={setNotes} multiline />
        </View>
      </AppBottomSheet>
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  chipRow: { ...flexRow, flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
});
