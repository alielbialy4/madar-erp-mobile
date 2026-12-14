import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { vaultsAPI } from '@/api/vaults';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppChip, AppDateRangePicker, AppIcon, AppSelect } from '@/components/ui';
import { FinancialRow } from '@/components/madar';
import { ResourceList } from '@/components/lists';
import { useColors } from '@/hooks/useColors';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { extractArray } from '@/utils/data';
import { asText, dateText, numberText } from '@/utils/format';
import { radius, spacing } from '@/constants/spacing';
import { flexRow } from '@/constants/layout';
import { statusTone } from '@/utils/statusTone';
import { formatVaultNote, formatVaultReference, vaultTypeLabel } from '@/utils/vaultLabels';
import type { ListParams, Vault } from '@/types/api';

type VaultTransactionRow = Record<string, unknown> & {
  id?: string | number;
  type?: string | null;
  direction?: string | null;
  amount?: string | number | null;
  note?: string | null;
  description?: string | null;
  reference?: string | null;
  reference_no?: string | null;
  reference_type?: string | null;
  reference_id?: string | number | null;
  created_at?: string | null;
  transaction_date?: string | null;
  vault_name?: string | null;
  financial_account_name?: string | null;
  branch_name?: string | null;
  vault?: { name?: string | null } | null;
  financial_account?: { name?: string | null } | null;
  financialAccount?: { name?: string | null } | null;
};

const TYPE_OPTIONS = [
  { label: 'كل أنواع الحركات', value: '' },
  { label: 'تحصيل مبيعات', value: 'sale_payment' },
  { label: 'فاتورة بيع', value: 'sale' },
  { label: 'إيداع خارجي', value: 'external_deposit' },
  { label: 'سحب خارجي', value: 'external_withdrawal' },
  { label: 'تحويل وارد', value: 'transfer_in' },
  { label: 'تحويل صادر', value: 'transfer_out' },
  { label: 'سداد مصروف', value: 'expense_payment' },
  { label: 'دفعة مورد', value: 'supplier_payment' },
  { label: 'رد نقدي لمرتجع', value: 'refund_payment' },
  { label: 'تسوية إغلاق وردية', value: 'shift_close_settlement' },
  { label: 'تحصيل توصيل من مندوب', value: 'delivery_collection' },
];

function typeLabel(type?: string | null) {
  switch (type) {
    case 'deposit':
      return 'إيداع';
    case 'withdraw':
    case 'withdrawal':
      return 'سحب';
    case 'transfer_in':
      return 'تحويل وارد';
    case 'transfer_out':
      return 'تحويل صادر';
    case 'sale':
      return 'بيع';
    case 'expense':
      return 'مصروف';
    case 'shift_close':
      return 'إغلاق وردية';
    case 'supplier_payment':
      return 'دفعة مورد';
    case 'customer_collection':
      return 'تحصيل عميل';
    case 'driver_settlement':
      return 'تسوية سائق';
    default:
      return type || 'حركة';
  }
}

const SORT_OPTIONS = [
  { label: 'الأحدث أولاً', value: 'created_at:desc' },
  { label: 'الأقدم أولاً', value: 'created_at:asc' },
  { label: 'الأعلى مبلغاً', value: 'amount:desc' },
  { label: 'الأقل مبلغاً', value: 'amount:asc' },
  { label: 'حسب النوع', value: 'type:asc' },
];

export function VaultTransactionsScreen({ navigation, route }: { navigation: any; route?: any }) {
  const c = useColors();
  const initialVaultId = String(route?.params?.vault_id ?? 'all');
  const [query, setQuery] = useState('');
  const [vaultId, setVaultId] = useState(initialVaultId);
  const [type, setType] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortOption, setSortOption] = useState('created_at:desc');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [vaultOptions, setVaultOptions] = useState<{ label: string; value: string }[]>([
    { label: 'كل الخزن', value: 'all' },
  ]);

  const debounced = useDebouncedValue(query);

  useEffect(() => {
    vaultsAPI
      .list({ active_only: false })
      .then((res) => {
        const list = extractArray<Vault>(res);
        setVaultOptions([
          { label: 'كل الخزن', value: 'all' },
          ...list.map((v) => ({
            label: v.code ? `${v.name} (${v.code})` : v.name,
            value: String(v.id),
          })),
        ]);
      })
      .catch(() => {});
  }, []);

  const advancedFilterCount = useMemo(
    () =>
      [vaultId !== 'all' ? vaultId : '', fromDate, toDate, sortOption !== 'created_at:desc' ? sortOption : ''].filter((v) => Boolean(v)).length,
    [fromDate, sortOption, toDate, vaultId],
  );
  const hasAnyFilter = Boolean(query.trim() || type || advancedFilterCount > 0);
  const QUICK_TYPES = [
    { label: 'الكل', value: '' },
    { label: 'تحصيل مبيعات', value: 'sale_payment' },
    { label: 'إيداع خارجي', value: 'external_deposit' },
    { label: 'سحب خارجي', value: 'external_withdrawal' },
    { label: 'سداد مصروف', value: 'expense_payment' },
    { label: 'دفعة مورد', value: 'supplier_payment' },
  ];

  const [sortBy, sortDir] = sortOption.split(':') as [string, 'asc' | 'desc'];

  const params = useMemo<ListParams>(
    () => ({
      vault_id: vaultId || 'all',
      per_page: 20,
      sort_by: sortBy || 'created_at',
      sort_dir: sortDir || 'desc',
      ...(debounced.trim() ? { search: debounced.trim() } : {}),
      ...(type ? { type } : {}),
      ...(fromDate ? { from_date: fromDate } : {}),
      ...(toDate ? { to_date: toDate } : {}),
    }),
    [debounced, fromDate, sortBy, sortDir, toDate, type, vaultId],
  );

  const { items, loading, refreshing, error, refresh, loadMore } =
    useListResource<VaultTransactionRow>(vaultsAPI.transactionsAll, params);

  const clearFilters = () => {
    setVaultId('all');
    setType('');
    setFromDate('');
    setToDate('');
    setSortOption('created_at:desc');
    setQuery('');
  };

  return (
    <>
      <ListScreenLayout
        title="حركات الخزن"
        subtitle="سجل مالي للقراءة والتتبع"
        noHeader
        onBack={navigation.goBack}
        searchValue={query}
        onSearchChange={setQuery}
        searchPlaceholder="بحث برقم المرجع أو الوصف..."
        commandsInlineOnPhone
        onRefresh={refresh}
        refreshing={refreshing}
        filters={
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ ...flexRow, alignItems: 'center', gap: spacing.xs }}>
            {QUICK_TYPES.map((qt) => (
              <AppChip
                key={qt.value || 'all'}
                label={qt.label}
                active={type === qt.value}
                onPress={() => setType(qt.value)}
              />
            ))}
            <AppChip
              label="الفلاتر"
              count={advancedFilterCount > 0 ? advancedFilterCount : undefined}
              active={advancedFilterCount > 0}
              onPress={() => setFiltersOpen(true)}
            />
            {hasAnyFilter ? <AppChip label="مسح" active={false} onPress={clearFilters} /> : null}
          </ScrollView>
        }
        hero={{
          eyebrow: 'المالية والخزينة',
          title: 'حركات الخزن',
          subtitle: 'متابعة الإيداعات والسحوبات والتحويلات وربطها بالورديات والمراجع',
          stats: [{ label: 'الحركات المعروضة', value: numberText(items.length) }],
          actions: (
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
              <AppButton
                title="الحسابات المالية"
                size="sm"
                variant="secondary"
                leftIcon="account-balance-wallet"
                onPress={() => navigation.navigate('FinancialAccounts')}
              />
              <AppButton
                title="الخزن النقدية"
                size="sm"
                variant="secondary"
                leftIcon="savings"
                onPress={() => navigation.navigate('Vaults')}
              />
            </View>
          ),
          compact: true,
        }}
      >
        <ResourceList
          data={items}
          loading={loading}
          refreshing={refreshing}
          error={error}
          onRefresh={refresh}
          onEndReached={loadMore}
          emptyTitle="لا توجد حركات خزنة"
          keyExtractor={(item, index) => `${asText(item.id, 'tx')}-${index}`}
          renderItem={({ item, index }) => {
            const vaultName =
              item.financial_account_name ??
              item.financial_account?.name ??
              item.financialAccount?.name ??
              item.vault_name ??
              item.vault?.name ??
              'حساب مالي';
            const refLabel = formatVaultReference(item);
            const tLabel = vaultTypeLabel(item.type);
            const isOut =
              item.direction === 'out' || item.type === 'withdrawal' || item.type === 'transfer_out' || item.type === 'expense_payment' || item.type === 'supplier_payment';
            const directionTone = isOut
              ? 'negative'
              : item.direction === 'in' || item.type === 'deposit' || item.type === 'transfer_in' || item.type === 'sale_payment' || item.type === 'sale'
                ? 'positive'
                : 'default';
            return (
              <FinancialRow
                primary={formatVaultNote(item.note ?? item.description, item.type) ?? tLabel}
                secondary={[vaultName, item.branch_name].filter(Boolean).join('\u200F · \u200F')}
                meta={[
                  dateText(item.transaction_date ?? item.created_at),
                  refLabel !== 'بدون مرجع' ? refLabel : null,
                ].filter(Boolean).join('\u200F · \u200F')}
                leading={
                  <View
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: radius.lg,
                      borderWidth: 1,
                      borderColor: isOut ? c.softDangerBorder : c.softSuccessBorder,
                      backgroundColor: isOut ? c.softDanger : c.softSuccess,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginEnd: spacing.xs,
                    }}
                  >
                    <AppIcon
                      name={isOut ? 'north-east' : 'south-west'}
                      size={18}
                      color={isOut ? c.danger : c.success}
                      weight="bold"
                    />
                  </View>
                }
                amount={item.amount ?? 0}
                currency="ج.م"
                amountTone={directionTone}
                status={<AppBadge label={tLabel} tone={statusTone(item.type)} dot />}
                showDivider={index < items.length - 1}
                onPress={() => navigation.navigate('VaultTransactionDetail', { id: String(item.id) })}
              />
            );
          }}
        />
      </ListScreenLayout>

      <AppBottomSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="تصفية حركات الخزن"
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="مسح الفلاتر"
              variant="secondary"
              onPress={() => {
                clearFilters();
                setFiltersOpen(false);
              }}
              style={{ flex: 1 }}
            />
            <AppButton title="تطبيق" onPress={() => setFiltersOpen(false)} style={{ flex: 1 }} />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppSelect label="الخزنة" value={vaultId} options={vaultOptions} onChange={(v) => setVaultId(v || 'all')} />
          <AppSelect label="نوع الحركة" value={type} options={TYPE_OPTIONS} onChange={setType} />
          <AppSelect label="الترتيب" value={sortOption} options={SORT_OPTIONS} onChange={(v) => setSortOption(v || 'created_at:desc')} />
          <AppDateRangePicker
            title="الفترة"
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
    </>
  );
}
