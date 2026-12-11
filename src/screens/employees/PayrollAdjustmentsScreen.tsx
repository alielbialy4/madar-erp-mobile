import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { hrAPI, type AdjustmentType, type PayrollAdjustment } from '@/api/hr';
import { employeesAPI, type McpEmployee } from '@/api/employees';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBanner, ConfirmDialog, useToast } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { AppBadge } from '@/components/ui/AppBadge';
import { AppButton, AppDatePicker, AppDateRangePicker, AppInput, AppSelect } from '@/components/ui';
import type { SelectOption } from '@/components/ui/AppSelect';
import { FinancialRow } from '@/components/madar';
import { AppSwipeRow } from '@/components/ui/AppSwipeRow';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { extractArray } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { normalizeYmd, todayLocalDateString } from '@/utils/dateLocal';
import { calendarDateText, money, normalizeCurrencyLabel } from '@/utils/format';
import { hasPermission } from '@/utils/permissions';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';

const statusLabel = (status: string) =>
  ({ pending: 'معلق', applied: 'مطبق', approved: 'معتمد', cancelled: 'ملغي' })[status] ?? status;

const statusTone = (status: string): 'success' | 'warning' | 'danger' | 'neutral' => {
  if (status === 'applied' || status === 'approved') return 'success';
  if (status === 'cancelled') return 'danger';
  if (status === 'pending') return 'warning';
  return 'neutral';
};

const typeOptions: SelectOption[] = [
  { label: 'حافز / إضافة', value: 'incentive' },
  { label: 'خصم / استقطاع', value: 'penalty' },
];

const CATEGORY_OPTIONS: SelectOption[] = [
  { label: 'مكافأة (Bonus)', value: 'bonus' },
  { label: 'بدل (Allowance)', value: 'allowance' },
  { label: 'عمولة إضافية (Commission)', value: 'commission' },
  { label: 'وقت إضافي (Overtime)', value: 'overtime' },
  { label: 'سلفة (Advance)', value: 'advance' },
  { label: 'خصم / جزاء (Deduction)', value: 'deduction' },
  { label: 'أخرى (Other)', value: 'other' },
];

const CATEGORY_LABELS: Record<string, string> = {
  bonus: 'مكافأة',
  allowance: 'بدل',
  commission: 'عمولة',
  overtime: 'وقت إضافي',
  advance: 'سلفة',
  deduction: 'خصم',
  other: 'أخرى',
};

const STATUS_FILTER_OPTIONS: SelectOption[] = [
  { label: 'كل الحالات', value: '' },
  { label: 'معلق', value: 'pending' },
  { label: 'مطبق', value: 'applied' },
  { label: 'ملغي', value: 'cancelled' },
];

const TYPE_FILTER_OPTIONS: SelectOption[] = [
  { label: 'كل الأنواع', value: '' },
  { label: 'حافز / إضافة', value: 'incentive' },
  { label: 'خصم / استقطاع', value: 'penalty' },
];

type PendingCancel = { adjustment: PayrollAdjustment } | null;

export function PayrollAdjustmentsScreen({ navigation }: { navigation?: any }) {
  const toast = useToast();
  const user = useAuthStore((state) => state.user);
  const viewMode = useBranchStore((state) => state.viewMode);
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const branches = useBranchStore((state) => state.branches);
  const isGlobal = viewMode === 'global';
  const currencyLabel = normalizeCurrencyLabel(
    (activeBranch?.settings as Record<string, unknown> | null | undefined)?.currency as string | undefined,
  );
  const canManage = hasPermission(user, 'manage_payroll_adjustments');

  const [items, setItems] = useState<PayrollAdjustment[]>([]);
  const [employees, setEmployees] = useState<McpEmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filterUserId, setFilterUserId] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterBranchId, setFilterBranchId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PayrollAdjustment | null>(null);
  const [userId, setUserId] = useState('');
  const [type, setType] = useState<AdjustmentType>('incentive');
  const [category, setCategory] = useState<string>('bonus');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(todayLocalDateString());
  const [saving, setSaving] = useState(false);

  const [pendingCancel, setPendingCancel] = useState<PendingCancel>(null);
  const [busy, setBusy] = useState(false);

  const employeeOptions = useMemo<SelectOption[]>(
    () => employees.map((e) => ({ label: e.name, value: String(e.id) })),
    [employees],
  );

  useEffect(() => {
    if (!canManage) return;
    employeesAPI
      .list({ limit: 200, with_profile_only: true })
      .then((res) => setEmployees(extractArray<McpEmployee>(res)))
      .catch(() => {});
  }, [canManage]);

  const load = useCallback(
    async (asRefresh = false) => {
      if (!canManage) return;
      if (asRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const adjRes = await hrAPI.adjustments.list({
          limit: 50,
          ...(filterUserId ? { user_id: Number(filterUserId) } : {}),
          ...(filterType ? { type: filterType } : {}),
          ...(filterStatus ? { status: filterStatus } : {}),
          ...(fromDate ? { from: fromDate } : {}),
          ...(toDate ? { to: toDate } : {}),
          ...(isGlobal && filterBranchId
            ? { branch_id: filterBranchId }
            : !isGlobal && activeBranch?.id
              ? { branch_id: activeBranch.id }
              : {}),
        });
        setItems(extractArray<PayrollAdjustment>(adjRes));
      } catch (err) {
        const message = normalizeApiError(err).message;
        setError(message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeBranch?.id, canManage, filterBranchId, filterStatus, filterType, filterUserId, fromDate, isGlobal, toDate],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const resetForm = useCallback(() => {
    setEditingItem(null);
    setUserId('');
    setType('incentive');
    setCategory('bonus');
    setAmount('');
    setReason('');
    setEffectiveDate(todayLocalDateString());
  }, []);

  const openCreateSheet = () => {
    resetForm();
    setSheetOpen(true);
  };

  const openEditSheet = (item: PayrollAdjustment) => {
    if (item.status !== 'pending') return;
    setEditingItem(item);
    setUserId(String(item.user_id ?? item.user?.id ?? ''));
    setType(item.type || 'incentive');
    setCategory(item.category || (item.type === 'incentive' ? 'bonus' : 'deduction'));
    setAmount(String(item.amount ?? ''));
    setReason(item.reason ?? '');
    setEffectiveDate(normalizeYmd(item.effective_date) || todayLocalDateString());
    setSheetOpen(true);
  };

  const handleTypeChange = (nextType: AdjustmentType) => {
    setType(nextType);
    if (nextType === 'penalty' && ['bonus', 'allowance', 'commission', 'overtime'].includes(category)) {
      setCategory('deduction');
    } else if (nextType === 'incentive' && ['advance', 'deduction'].includes(category)) {
      setCategory('bonus');
    }
  };

  const submitForm = async () => {
    if ((!editingItem && !userId) || !amount || Number(amount) <= 0) return;
    setSaving(true);
    setError(null);
    try {
      if (editingItem) {
        await hrAPI.adjustments.update(editingItem.id, {
          type,
          category,
          amount: Number(amount),
          reason: reason.trim() || null,
          effective_date: effectiveDate,
        });
        toast.success('تم تحديث التسوية بنجاح');
      } else {
        await hrAPI.adjustments.create({
          user_id: Number(userId),
          ...(activeBranch?.id && !isGlobal ? { branch_id: activeBranch.id } : {}),
          type,
          category,
          amount: Number(amount),
          reason: reason.trim() || null,
          effective_date: effectiveDate,
        });
        toast.success('تم إضافة التسوية بنجاح');
      }
      resetForm();
      setSheetOpen(false);
      await load();
    } catch (err) {
      const message = normalizeApiError(err).message;
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const cancelAdjustment = async () => {
    if (!pendingCancel) return;
    setBusy(true);
    try {
      await hrAPI.adjustments.cancel(pendingCancel.adjustment.id);
      toast.success('تم إلغاء التسوية');
      setPendingCancel(null);
      await load();
    } catch (err) {
      const message = normalizeApiError(err).message;
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const activeFilterCount = [
    filterUserId,
    filterType,
    filterStatus,
    isGlobal ? filterBranchId : '',
    fromDate,
    toDate,
  ].filter(Boolean).length;

  const clearFilters = () => {
    setFilterUserId('');
    setFilterType('');
    setFilterStatus('');
    setFilterBranchId('');
    setFromDate('');
    setToDate('');
  };

  if (!canManage) {
    return (
      <ListScreenLayout title="تسويات الرواتب" subtitle="الحوافز والخصومات">
        <AppBanner tone="warning" message="تتطلب هذه الشاشة صلاحية إدارة تسويات الرواتب." />
      </ListScreenLayout>
    );
  }

  return (
    <ListScreenLayout
      title="تسويات الرواتب"
      subtitle="إضافة الحوافز، البدلات، السلف والخصومات على رواتب العاملين"
      onBack={navigation?.goBack}
      onRefresh={() => void load(true)}
      refreshing={refreshing}
      fab={{ label: 'تسوية جديدة', icon: 'add', onPress: openCreateSheet }}
      filters={
        <View style={styles.filterRow}>
          <AppButton
            title={activeFilterCount > 0 ? `تصفية (${activeFilterCount})` : 'تصفية'}
            size="sm"
            variant={activeFilterCount > 0 ? 'primary' : 'outline'}
            onPress={() => setFiltersOpen(true)}
          />
          {activeFilterCount > 0 ? (
            <AppButton title="مسح الفلاتر" size="sm" variant="outline" onPress={clearFilters} />
          ) : null}
        </View>
      }
      hero={{
        eyebrow: 'الموارد البشرية',
        title: 'التسويات المالية',
        subtitle: 'حافز أو سلفة أو خصم يُطبق على مسير الرواتب',
        stats: [{ label: 'المعروض', value: items.length }],
        compact: true,
        actions: <AppButton title="+ تسوية جديدة" size="sm" onPress={openCreateSheet} />,
      }}
    >
      {error ? <AppBanner tone="danger" message={error} /> : null}

      <ResourceList
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={() => void load(true)}
        emptyTitle="لا توجد تسويات مسجلة"
        emptyCtaLabel="تسوية جديدة"
        onEmptyCta={openCreateSheet}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => {
          const catLabel = item.category ? CATEGORY_LABELS[item.category] ?? item.category : null;
          return (
            <AppSwipeRow
              rightActions={[
                ...(item.status === 'pending'
                  ? [
                      {
                        label: 'تعديل',
                        icon: 'edit' as const,
                        tone: 'default' as const,
                        onPress: () => openEditSheet(item),
                      },
                      {
                        label: 'إلغاء',
                        icon: 'close' as const,
                        tone: 'danger' as const,
                        onPress: () => setPendingCancel({ adjustment: item }),
                      },
                    ]
                  : []),
              ]}
            >
              <FinancialRow
                primary={item.user?.name ?? `#${item.user_id ?? '—'}`}
                secondary={[
                  item.type === 'incentive' ? 'حافز' : 'خصم',
                  catLabel,
                  calendarDateText(item.effective_date ? String(item.effective_date) : ''),
                  item.reason || null,
                ].filter(Boolean).join(' · ')}
                meta={money(item.amount)}
                amount={item.type === 'incentive' ? Number(item.amount ?? 0) : -Number(item.amount ?? 0)}
                currency={currencyLabel}
                amountTone={item.type === 'incentive' ? 'positive' : 'negative'}
                status={<AppBadge label={statusLabel(item.status)} tone={statusTone(item.status)} />}
                onPress={item.status === 'pending' ? () => openEditSheet(item) : undefined}
              />
            </AppSwipeRow>
          );
        }}
      />

      <AppBottomSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="تصفية التسويات"
        size="form"
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
          <AppSelect
            label="العامل"
            value={filterUserId}
            options={[{ label: 'كل العاملين', value: '' }, ...employeeOptions]}
            onChange={setFilterUserId}
          />
          <AppSelect label="النوع" value={filterType} options={TYPE_FILTER_OPTIONS} onChange={setFilterType} />
          <AppSelect label="الحالة" value={filterStatus} options={STATUS_FILTER_OPTIONS} onChange={setFilterStatus} />
          {isGlobal ? (
            <AppSelect
              label="الفرع"
              value={filterBranchId}
              options={[{ label: 'كل الفروع', value: '' }, ...branches.map((b) => ({ label: b.name, value: String(b.id) }))]}
              onChange={setFilterBranchId}
            />
          ) : null}
          <AppDateRangePicker
            title="فترة السريان"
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
            <AppButton title="مسح الفلاتر" variant="outline" onPress={clearFilters} style={{ flex: 1 }} />
            <AppButton title="تطبيق" onPress={() => setFiltersOpen(false)} style={{ flex: 1 }} />
          </View>
        </View>
      </AppBottomSheet>

      <AppBottomSheet
        visible={sheetOpen}
        onClose={() => {
          if (saving) return;
          resetForm();
          setSheetOpen(false);
        }}
        title={editingItem ? 'تعديل تسوية معلقة' : 'تسوية جديدة'}
        size="form"
        footer={(
          <View style={styles.modalFooter}>
            <AppButton
              title="إغلاق"
              variant="outline"
              onPress={() => {
                resetForm();
                setSheetOpen(false);
              }}
              disabled={saving}
            />
            <AppButton
              title={editingItem ? 'حفظ التعديلات' : 'إضافة'}
              onPress={() => void submitForm()}
              disabled={saving || (!editingItem && !userId) || !Number(amount)}
              loading={saving}
            />
          </View>
        )}
      >
        <AppSelect
          label="العامل"
          value={userId}
          options={employeeOptions}
          onChange={setUserId}
          disabled={Boolean(editingItem)}
          required
        />
        <AppSelect
          label="النوع"
          value={type}
          options={typeOptions}
          onChange={(v) => handleTypeChange((v as AdjustmentType) || 'incentive')}
        />
        <AppSelect
          label="التصنيف"
          value={category}
          options={CATEGORY_OPTIONS}
          onChange={(v) => setCategory(v || 'other')}
        />
        <AppInput
          label="المبلغ"
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          required
          placeholder="0.00"
        />
        <AppDatePicker label="تاريخ السريان" value={effectiveDate} onChange={setEffectiveDate} required />
        <AppInput label="السبب" value={reason} onChangeText={setReason} placeholder="سبب التسوية أو السلفة أو الخصم" multiline />
        {error ? <AppBanner tone="danger" message={error} /> : null}
      </AppBottomSheet>

      <ConfirmDialog
        visible={Boolean(pendingCancel)}
        title="إلغاء التسوية"
        message="سيتم إلغاء هذه التسوية ولن تُطبق على مسير الرواتب."
        confirmLabel="إلغاء التسوية"
        variant="danger"
        loading={busy}
        onCancel={() => setPendingCancel(null)}
        onConfirm={() => void cancelAdjustment()}
      />
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  modalFooter: { flexDirection: 'row-reverse', gap: 12, paddingTop: 12 },
  filterRow: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs },
});
