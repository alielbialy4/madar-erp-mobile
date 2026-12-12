import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { ApiEnvelope, ListParams, Vault } from '@/types/api';
import type { Expense, ExpenseCategory } from '@/types/expenses';
import type { ShiftFilterUser, ShiftListRow } from '@/types/shifts';
import { expensesAPI } from '@/api/expenses';
import { shiftsAPI } from '@/api/shifts';
import { vaultsAPI } from '@/api/vaults';
import { formatShiftLabel } from '@/utils/shiftLabel';
import { ListScreenLayout, MasterDetailLayout } from '@/components/layout';
import { AppButton, AppChip, AppIcon } from '@/components/ui';
import { AppBadge } from '@/components/ui/AppBadge';
import { FinancialRow, MetricBlock } from '@/components/madar';
import { ResourceList } from '@/components/lists';
import { ExpenseDetailScreen } from '@/screens/expenses/ExpenseDetailScreen';
import { useListResource } from '@/hooks/useListResource';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useBranchStore } from '@/store/branchStore';
import { usePermissions } from '@/hooks/usePermissions';
import { useColors } from '@/hooks/useColors';
import { isTablet } from '@/constants/responsive';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { extractArray } from '@/utils/data';
import { calendarDateText, dateText, money, numberText } from '@/utils/format';
import { expensePaymentTotals } from '@/utils/expenseFinancials';
import {
  EMPTY_EXPENSE_FILTERS,
  ExpenseFiltersSheet,
  countExpenseFilters,
  type ExpenseListFilters,
} from './ExpenseFiltersSheet';

function statusPresentation(status?: string): { label: string; tone: 'default' | 'success' | 'warning' | 'danger' | 'info' } {
  switch (status) {
    case 'paid': return { label: 'مدفوع', tone: 'success' };
    case 'partially_paid': return { label: 'مدفوع جزئياً', tone: 'warning' };
    case 'approved': return { label: 'معتمد', tone: 'info' };
    case 'draft': return { label: 'مسودة', tone: 'default' };
    case 'cancelled': return { label: 'ملغي', tone: 'danger' };
    default: return { label: 'غير مدفوع', tone: 'warning' };
  }
}
function paymentSourceLabel(expense: Expense): string {
  if (expense.cash_source === 'drawer') return 'درج الوردية';
  const names = (expense.payment_lines ?? expense.paymentLines ?? [])
    .filter((line) => line.status !== 'reversed')
    .map((line) => line.financial_account?.name ?? line.financialAccount?.name ?? line.vault?.name)
    .filter(Boolean);
  return names.length > 0 ? Array.from(new Set(names)).join('، ') : 'حساب مالي';
}

export function ExpensesScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const tablet = isTablet(width);
  const { can } = usePermissions();
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const viewMode = useBranchStore((state) => state.viewMode);
  const branches = useBranchStore((state) => state.branches);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [filters, setFilters] = useState<ExpenseListFilters>({ ...EMPTY_EXPENSE_FILTERS });
  const [filterOpen, setFilterOpen] = useState(false);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [vaultOptions, setVaultOptions] = useState<{ label: string; value: string }[]>([]);
  const [shiftOptions, setShiftOptions] = useState<{ label: string; value: string }[]>([]);
  const [userOptions, setUserOptions] = useState<{ label: string; value: string }[]>([]);
  const [summary, setSummary] = useState<{ total: number; count: number }>({ total: 0, count: 0 });
  const [focusVersion, setFocusVersion] = useState(0);
  const debouncedQuery = useDebouncedValue(query);

  const canCreate = can(['pay_expense', 'process_sales', 'manage_expenses', 'access_admin_routes']);
  const canManage = can(['manage_expenses', 'access_admin_routes']);
  const globalView = viewMode === 'global';

  useEffect(() => {
    expensesAPI.getCategories({
      is_active: true,
      ...(viewMode === 'branch' && activeBranch?.id ? { branch_id: activeBranch.id } : {}),
    })
      .then((response) => setCategories(extractArray<ExpenseCategory>(response)))
      .catch(() => setCategories([]));
  }, [activeBranch?.id, viewMode]);

  useFocusEffect(useCallback(() => {
    setFocusVersion((version) => version + 1);
  }, []));

  const effectiveFilterBranchId = globalView ? filters.branch_id || undefined : activeBranch?.id;

  useEffect(() => {
    let alive = true;
    vaultsAPI
      .list({ active_only: false, ...(effectiveFilterBranchId ? { branch_id: effectiveFilterBranchId } : {}) })
      .then((res) => {
        if (!alive) return;
        const rows = extractArray<Vault>(res);
        setVaultOptions(
          rows.map((v) => ({
            label: v.code ? `${v.name} (${v.code})` : v.name,
            value: String(v.id),
          })),
        );
      })
      .catch(() => {
        if (alive) setVaultOptions([]);
      });
    shiftsAPI
      .list({ per_page: 50, ...(effectiveFilterBranchId ? { branch_id: effectiveFilterBranchId } : {}) })
      .then((res) => {
        if (!alive) return;
        const rows = extractArray<ShiftListRow>(res);
        setShiftOptions(
          rows.map((s) => ({
            label: formatShiftLabel(s, s.id, s.branch?.name),
            value: String(s.id),
          })),
        );
      })
      .catch(() => {
        if (alive) setShiftOptions([]);
      });
    shiftsAPI
      .filterUsers(effectiveFilterBranchId ? { branch_id: effectiveFilterBranchId } : undefined)
      .then((res) => {
        if (!alive) return;
        const rows = extractArray<ShiftFilterUser>(res);
        setUserOptions(rows.map((u) => ({ label: u.name, value: String(u.id) })));
      })
      .catch(() => {
        if (alive) setUserOptions([]);
      });
    return () => {
      alive = false;
    };
  }, [effectiveFilterBranchId]);

  const [sortBy, sortDir] = (filters.sort_option || 'expense_date:desc').split(':') as [string, 'asc' | 'desc'];

  const listParams = useMemo<ListParams>(() => ({
    ...(debouncedQuery.trim() ? { search: debouncedQuery.trim() } : {}),
    ...(filters.expense_category_id ? { expense_category_id: filters.expense_category_id } : {}),
    ...(filters.vault_id ? { vault_id: filters.vault_id } : {}),
    ...(filters.shift_id ? { shift_id: filters.shift_id } : {}),
    ...(filters.user_id ? { user_id: filters.user_id } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.cash_source ? { cash_source: filters.cash_source } : {}),
    ...(filters.from_date ? { from_date: filters.from_date } : {}),
    ...(filters.to_date ? { to_date: filters.to_date } : {}),
    ...(filters.min_amount ? { min_amount: filters.min_amount } : {}),
    ...(filters.max_amount ? { max_amount: filters.max_amount } : {}),
    ...(globalView && filters.branch_id
      ? { branch_id: filters.branch_id }
      : !globalView && activeBranch?.id
        ? { branch_id: activeBranch.id }
        : {}),
    sort_by: sortBy || 'expense_date',
    sort_dir: sortDir || 'desc',
    focus_version: focusVersion,
  }), [activeBranch, debouncedQuery, filters, focusVersion, globalView, sortBy, sortDir]);

  const loader = useCallback(async (params: ListParams): Promise<ApiEnvelope<Expense[]>> => {
    const requestParams = { ...params };
    delete requestParams.focus_version;
    const response = await expensesAPI.getAll(requestParams);
    const payload = response.data;
    setSummary({
      total: Number(payload?.summary?.total ?? 0),
      count: Number(payload?.summary?.count ?? 0),
    });
    return {
      ...response,
      data: payload?.expenses ?? [],
      pagination: payload?.pagination,
    };
  }, []);

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<Expense>(loader, listParams);
  const activeFilterCount = countExpenseFilters(filters);

  const openExpense = (id: number) => {
    if (tablet) {
      setSelectedId(id);
      return;
    }
    navigation.navigate('ExpenseDetail', { id });
  };

  useEffect(() => {
    if (!tablet || items.length === 0) return;
    if (selectedId == null || !items.some((it) => it.id === selectedId)) {
      setSelectedId(items[0].id);
    }
  }, [tablet, items, selectedId]);

  return (
    <>
      <ListScreenLayout
        title="المصروفات"
        subtitle="الالتزام المالي، الدفع، والمراجعة"
        noHeader
        searchValue={query}
        onSearchChange={setQuery}
        searchPlaceholder="التصنيف، الوصف أو المرجع..."
        commandsInlineOnPhone
        onRefresh={refresh}
        refreshing={refreshing}
        contentStyle={tablet ? { flex: 1 } : undefined}
        filters={(
          <View style={{ ...flexRow, flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs }}>
            <AppChip
              label="الكل"
              active={filters.status === ''}
              onPress={() => setFilters((prev) => ({ ...prev, status: '' }))}
            />
            <AppChip
              label="مدفوع"
              active={filters.status === 'paid'}
              onPress={() => setFilters((prev) => ({ ...prev, status: prev.status === 'paid' ? '' : 'paid' }))}
            />
            <AppChip
              label="مدفوع جزئياً"
              active={filters.status === 'partially_paid'}
              onPress={() => setFilters((prev) => ({ ...prev, status: prev.status === 'partially_paid' ? '' : 'partially_paid' }))}
            />
            <AppChip
              label="غير مدفوع"
              active={filters.status === 'pending'}
              onPress={() => setFilters((prev) => ({ ...prev, status: prev.status === 'pending' ? '' : 'pending' }))}
            />
            <AppChip
              label="ملغي"
              active={filters.status === 'cancelled'}
              onPress={() => setFilters((prev) => ({ ...prev, status: prev.status === 'cancelled' ? '' : 'cancelled' }))}
            />
            <AppButton
              title={activeFilterCount > 0 ? `الفلاتر (${numberText(activeFilterCount)})` : 'الفلاتر'}
              variant={activeFilterCount > 0 ? 'primary' : 'secondary'}
              size="sm"
              leftIcon="filter-list"
              onPress={() => setFilterOpen(true)}
            />
            {activeFilterCount > 0 ? (
              <AppButton
                title="مسح"
                variant="ghost"
                size="sm"
                leftIcon="close"
                onPress={() => setFilters({ ...EMPTY_EXPENSE_FILTERS })}
              />
            ) : null}
          </View>
        )}
        hero={{
          eyebrow: globalView ? 'مالية كل الفروع' : activeBranch?.name ?? 'المالية',
          title: 'المصروفات التشغيلية',
          subtitle: 'افصل تاريخ الاستحقاق عن حركة الدفع وراجع المتبقي قبل أي إجراء',
          stats: [
            { label: 'عدد المصروفات', value: numberText(summary.count) },
            { label: 'نتائج ظاهرة', value: numberText(items.length) },
          ],
          actions: (
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
              {canCreate ? (
                <AppButton
                  title="مصروف جديد"
                  leftIcon="add"
                  size="sm"
                  onPress={() => navigation.navigate('ExpenseCreate')}
                />
              ) : null}
              {canManage ? (
                <AppButton
                  title="التصنيفات"
                  leftIcon="category"
                  variant="secondary"
                  size="sm"
                  onPress={() => navigation.navigate('ExpenseCategories')}
                />
              ) : null}
              {canManage ? (
                <AppButton
                  title="المتكررة"
                  leftIcon="event-repeat"
                  variant="secondary"
                  size="sm"
                  onPress={() => navigation.navigate('RecurringExpenses')}
                />
              ) : null}
            </View>
          ),
          compact: true,
        }}
        fab={canCreate ? { onPress: () => navigation.navigate('ExpenseCreate'), label: 'مصروف جديد' } : undefined}
      >
        <MasterDetailLayout
          emptyTitle="اختر مصروفًا"
          emptyMessage="اختر مصروفًا من القائمة لمراجعة الالتزام والدفع دون مغادرة الشاشة."
          master={
            <ResourceList<Expense>
              data={items}
              loading={loading}
              refreshing={refreshing}
              error={error}
              onRefresh={refresh}
              onEndReached={loadMore}
              emptyTitle="لا توجد مصروفات مطابقة"
              emptyCtaLabel={canCreate ? 'تسجيل مصروف' : undefined}
              onEmptyCta={canCreate ? () => navigation.navigate('ExpenseCreate') : undefined}
              keyExtractor={(item) => String(item.id)}
              header={
                <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.sm }}>
                  <MetricBlock
                    label="إجمالي المصروفات"
                    value={summary.total}
                    currency="ج.م"
                    level="B"
                    tone="negative"
                    style={{ flex: 1, minWidth: 180 }}
                  />
                  <MetricBlock
                    label="عدد المصروفات"
                    value={numberText(summary.count)}
                    level="B"
                    style={{ flex: 1, minWidth: 140 }}
                  />
                </View>
              }
              renderItem={({ item }) => {
                const payment = expensePaymentTotals(item);
                const status = statusPresentation(item.status);
                const isCancelled = item.status === 'cancelled';
                const hasRemaining = !isCancelled && payment.remaining > 0;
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
                          backgroundColor: isCancelled ? c.softDanger : hasRemaining ? c.softWarning : c.softSuccess,
                          borderWidth: StyleSheet.hairlineWidth,
                          borderColor: isCancelled ? c.softDangerBorder : hasRemaining ? c.softWarningBorder : c.softSuccessBorder,
                        }}
                      >
                        <AppIcon
                          name="receipt-long"
                          size={18}
                          color={isCancelled ? c.danger : hasRemaining ? c.warning : c.success}
                        />
                      </View>
                    )}
                    primary={item.category?.name ?? `مصروف \u2066#${item.id}\u2069`}
                    secondary={item.description?.trim() || 'بدون وصف'}
                    meta={[
                      item.expense_date ? calendarDateText(item.expense_date) : dateText(item.created_at ?? ''),
                      globalView ? item.branch?.name ?? 'مصروف عام' : null,
                      paymentSourceLabel(item),
                      payment.remaining > 0 ? `متبقي ${money(payment.remaining)}` : 'مسدد',
                    ].filter(Boolean).join('\u200F · \u200F')}
                    amount={item.amount}
                    currency="ج.م"
                    amountTone={hasRemaining ? 'negative' : 'default'}
                    status={<AppBadge label={status.label} tone={status.tone} />}
                    selected={tablet && selectedId === item.id}
                    onPress={() => openExpense(item.id)}
                  />
                );
              }}
            />
          }
          detail={
            selectedId != null ? (
              <ExpenseDetailScreen
                key={selectedId}
                route={{
                  key: `embedded-expense-${selectedId}`,
                  name: 'ExpenseDetail',
                  params: { id: selectedId, embedded: true },
                } as any}
                navigation={{
                  goBack: () => setSelectedId(null),
                  navigate: navigation.navigate,
                  setOptions: () => undefined,
                } as any}
              />
            ) : null
          }
        />
      </ListScreenLayout>

      <ExpenseFiltersSheet
        visible={filterOpen}
        filters={filters}
        categories={categories}
        branches={branches}
        vaultOptions={vaultOptions}
        shiftOptions={shiftOptions}
        userOptions={userOptions}
        showBranch={globalView}
        onClose={() => setFilterOpen(false)}
        onApply={setFilters}
      />
    </>
  );
}
