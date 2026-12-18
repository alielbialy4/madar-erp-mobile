import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { ApiEnvelope, ListParams } from '@/types/api';
import type { Expense, ExpenseCategory } from '@/types/expenses';
import { expensesAPI } from '@/api/expenses';
import { shiftsAPI } from '@/api/shifts';
import { vaultsAPI } from '@/api/vaults';
import { HeroActionChip, ListScreenLayout, MasterDetailLayout } from '@/components/layout';
import { AppButton } from '@/components/ui';
import { AppBadge } from '@/components/ui/AppBadge';
import { AppErrorState } from '@/components/feedback';
import { FinancialRow } from '@/components/madar';
import { ResourceList } from '@/components/lists';
import { ExpenseDetailScreen } from '@/screens/expenses/ExpenseDetailScreen';
import { useListResource } from '@/hooks/useListResource';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useBranchStore } from '@/store/branchStore';
import { usePermissions } from '@/hooks/usePermissions';
import { isTablet } from '@/constants/responsive';
import { useWindowDimensions } from 'react-native';
import { extractArray } from '@/utils/data';
import { dateText, money, numberText } from '@/utils/format';
import { expensePaymentTotals } from '@/utils/expenseFinancials';
import {
  EMPTY_EXPENSE_FILTERS,
  buildExpenseListParams,
  countExpenseFilters,
  type ExpenseListFilters,
} from '@/utils/expenseListFilters';
import {
  ExpenseFiltersSheet,
  type ExpenseFilterOption,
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
  const [vaultOptions, setVaultOptions] = useState<ExpenseFilterOption[]>([]);
  const [shiftOptions, setShiftOptions] = useState<ExpenseFilterOption[]>([]);
  const [userOptions, setUserOptions] = useState<ExpenseFilterOption[]>([]);
  const [summary, setSummary] = useState<{ total: number; count: number }>({ total: 0, count: 0 });
  const [focusVersion, setFocusVersion] = useState(0);
  const debouncedQuery = useDebouncedValue(query);

  const canView = can([
    'view_expenses',
    'manage_expenses',
    'approve_expenses',
    'pay_expense',
    'record_register_expense',
    'access_admin_routes',
  ]);
  const canCreate = can([
    'create_expenses',
    'record_register_expense',
    'manage_expenses',
    'approve_expenses',
    'access_admin_routes',
  ]);
  const canManage = can(['manage_expenses', 'approve_expenses', 'access_admin_routes']);
  const canViewVaults = can([
    'view_financial_accounts',
    'view_account_balances',
    'manage_financial_accounts',
    'manage_treasuries',
    'access_admin_routes',
  ]);
  const globalView = viewMode === 'global';
  const filterBranchId = globalView ? (filters.branch_id || null) : (activeBranch?.id ?? null);

  useEffect(() => {
    if (!canView && !canCreate) {
      setCategories([]);
      return;
    }
    expensesAPI.getCategories({
      is_active: true,
      ...(viewMode === 'branch' && activeBranch?.id ? { branch_id: activeBranch.id } : {}),
    })
      .then((response) => setCategories(extractArray<ExpenseCategory>(response)))
      .catch(() => setCategories([]));
  }, [activeBranch?.id, canCreate, canView, viewMode]);

  useEffect(() => {
    if (!canView) {
      setVaultOptions([]);
      setShiftOptions([]);
      setUserOptions([]);
      return;
    }
    let active = true;
    const branchParams = filterBranchId ? { branch_id: filterBranchId } : {};
    void Promise.all([
      canViewVaults
        ? vaultsAPI.list({ active_only: true, ...branchParams }).then((response) =>
            extractArray<{ id?: string; name?: string }>(response).map((vault) => ({
              value: String(vault.id ?? ''),
              label: String(vault.name ?? vault.id ?? ''),
            })).filter((row) => row.value),
          ).catch(() => [] as ExpenseFilterOption[])
        : Promise.resolve([] as ExpenseFilterOption[]),
      shiftsAPI.list({ per_page: 50, status: 'open', ...branchParams }).then((response) =>
        extractArray<{ id?: string; shift_no?: number | null; user?: { name?: string } | null }>(response).map((shift) => ({
          value: String(shift.id ?? ''),
          label: `#${shift.shift_no ?? shift.id}${shift.user?.name ? ` — ${shift.user.name}` : ''}`,
        })).filter((row) => row.value),
      ).catch(() => [] as ExpenseFilterOption[]),
      shiftsAPI.filterUsers(branchParams).then((response) =>
        extractArray<{ id?: number; name?: string }>(response).map((user) => ({
          value: String(user.id ?? ''),
          label: String(user.name ?? user.id ?? ''),
        })).filter((row) => row.value),
      ).catch(() => [] as ExpenseFilterOption[]),
    ]).then(([vaults, shifts, users]) => {
      if (!active) return;
      setVaultOptions(vaults);
      setShiftOptions(shifts);
      setUserOptions(users);
    });
    return () => {
      active = false;
    };
  }, [canView, canViewVaults, filterBranchId]);

  useFocusEffect(useCallback(() => {
    setFocusVersion((version) => version + 1);
  }, []));

  const listParams = useMemo<ListParams>(() => ({
    ...buildExpenseListParams({
      search: debouncedQuery,
      filters,
      globalView,
      activeBranchId: activeBranch?.id ?? null,
    }),
    focus_version: focusVersion,
  }), [activeBranch?.id, debouncedQuery, filters, focusVersion, globalView]);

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

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<Expense>(
    loader,
    listParams,
    { refreshOnFocus: true, invalidateDomains: ['expenses', 'vaults', 'shifts'], enabled: canView },
  );
  const activeFilterCount = countExpenseFilters(filters);

  if (!canView) {
    return (
      <ListScreenLayout
        title="المصروفات"
        subtitle="الالتزام المالي، الدفع، والمراجعة"
        noHeader
        hero={{
          eyebrow: globalView ? 'مالية كل الفروع' : activeBranch?.name ?? 'المالية',
          title: 'المصروفات التشغيلية',
          subtitle: canCreate ? 'يمكنك تسجيل مصروف جديد فقط دون استعراض سجل المصروفات.' : 'لا تملك صلاحية الوصول إلى المصروفات.',
          actions: canCreate ? (
            <HeroActionChip label="مصروف جديد" icon="add" onPress={() => navigation.navigate('ExpenseCreate')} />
          ) : undefined,
          compact: true,
        }}
        fab={canCreate ? { onPress: () => navigation.navigate('ExpenseCreate'), label: 'مصروف جديد' } : undefined}
      >
        <AppErrorState
          message={canCreate ? 'لا تملك صلاحية عرض سجل المصروفات. استخدم «مصروف جديد» للتسجيل.' : 'لا تملك صلاحية عرض المصروفات.'}
        />
      </ListScreenLayout>
    );
  }

  const openExpense = (id: number) => {
    if (tablet) {
      setSelectedId(id);
      return;
    }
    navigation.navigate('ExpenseDetail', { id });
  };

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
          <AppButton
            title={activeFilterCount > 0 ? `الفلاتر (${numberText(activeFilterCount)})` : 'الفلاتر'}
            variant={activeFilterCount > 0 ? 'secondary' : 'outline'}
            size="sm"
            onPress={() => setFilterOpen(true)}
          />
        )}
        hero={{
          eyebrow: globalView ? 'مالية كل الفروع' : activeBranch?.name ?? 'المالية',
          title: 'المصروفات التشغيلية',
          subtitle: 'افصل تاريخ الاستحقاق عن حركة الدفع وراجع المتبقي قبل أي إجراء',
          stats: [
            { label: 'إجمالي مستحق', value: money(summary.total), tone: 'danger' },
            { label: 'عدد المصروفات', value: numberText(summary.count) },
            { label: 'نتائج ظاهرة', value: numberText(items.length) },
          ],
          actions: (
            <>
              {canCreate ? <HeroActionChip label="مصروف جديد" icon="add" onPress={() => navigation.navigate('ExpenseCreate')} /> : null}
              {canManage ? <HeroActionChip label="التصنيفات" icon="category" onPress={() => navigation.navigate('ExpenseCategories')} /> : null}
              {canManage ? <HeroActionChip label="المتكررة" icon="event-repeat" onPress={() => navigation.navigate('RecurringExpenses')} /> : null}
            </>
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
              renderItem={({ item }) => {
                const payment = expensePaymentTotals(item);
                const status = statusPresentation(item.status);
                return (
                  <FinancialRow
                    primary={item.category?.name ?? `مصروف #${item.id}`}
                    secondary={item.description?.trim() || 'بدون وصف'}
                    meta={[
                      dateText(item.expense_date ?? item.created_at ?? ''),
                      globalView ? item.branch?.name ?? 'مصروف عام' : null,
                      paymentSourceLabel(item),
                      payment.remaining > 0 ? `متبقي ${money(payment.remaining)}` : 'مسدد',
                    ].filter(Boolean).join(' · ')}
                    amount={item.amount}
                    currency="ج.م"
                    amountTone={payment.remaining > 0 ? 'negative' : 'default'}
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
        vaults={vaultOptions}
        shifts={shiftOptions}
        users={userOptions}
        showBranch={globalView}
        onClose={() => setFilterOpen(false)}
        onApply={setFilters}
      />
    </>
  );
}
