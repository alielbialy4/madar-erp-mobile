import React, { useMemo, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { salesAPI } from '@/api/sales';
import { ListScreenLayout, MasterDetailLayout } from '@/components/layout';
import { ResourceList } from '@/components/lists';
import { SaleInvoiceCard } from '@/components/sales/SaleInvoiceCard';
import { SaleDetail } from '@/screens/sales/SaleDetailScreen';
import { SalesFiltersSheet } from '@/screens/sales/SalesFiltersSheet';
import { AppButton } from '@/components/ui';
import { AppEmptyState } from '@/components/feedback';
import { useBranchStore } from '@/store/branchStore';
import { useBranchSettingsLocale } from '@/utils/branchSettingsCopy';
import { useColors } from '@/hooks/useColors';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { isTablet } from '@/constants/responsive';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { money, numberText } from '@/utils/format';
import {
  EMPTY_SALES_LIST_FILTERS,
  buildSalesListParams,
  countSalesListFilters,
  type SalesListFilterState,
} from '@/utils/salesListFilters';
import type { Sale } from '@/types/api';

function amount(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function isCompletedStatus(status: string | null | undefined): boolean {
  const key = String(status ?? '').trim().toLowerCase();
  return key === 'completed' || key === 'complete';
}

export function SalesScreen({ navigation }: { navigation: { navigate: (a: string, b?: object) => void } }) {
  const c = useColors();
  const { t } = useBranchSettingsLocale();
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const branches = useBranchStore((s) => s.branches);
  const hasBranchScope = Boolean(activeBranch?.id);
  const { width } = useWindowDimensions();
  const tablet = isTablet(width);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<SalesListFilterState>({ ...EMPTY_SALES_LIST_FILTERS });
  const [filterOpen, setFilterOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<string | undefined>();
  const debounced = useDebouncedValue(query);
  const listParams = useMemo(() => ({ ...buildSalesListParams(debounced, filters), summary: 1 }), [debounced, filters]);
  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<Sale & Record<string, unknown>>(
    salesAPI.getAll,
    listParams,
    { refreshOnFocus: true, invalidateDomains: ['sales'], enabled: hasBranchScope },
  );

  const activeFilterCount = countSalesListFilters(filters);

  const heroStats = useMemo(() => {
    let completed = 0;
    let pageTotal = 0;
    for (const item of items) {
      if (isCompletedStatus(item.status)) completed += 1;
      pageTotal += amount(item.total);
    }
    return [
      { label: 'الفواتير', value: items.length },
      { label: 'مكتملة', value: completed, tone: 'success' as const },
      { label: 'إجمالي الصفحة', value: money(pageTotal), tone: 'default' as const },
      ...(activeFilterCount > 0
        ? [{ label: 'فلاتر نشطة', value: activeFilterCount, tone: 'warning' as const }]
        : []),
    ];
  }, [items, activeFilterCount]);

  const openSale = (sale: Sale) => {
    if (tablet) {
      setSelectedId(Number(sale.id));
      setSelectedInvoice(sale.invoice_number ?? undefined);
      return;
    }
    navigation.navigate('SaleDetail', { id: sale.id, invoice: sale.invoice_number });
  };

  return (
    <>
      <ListScreenLayout
        title="المبيعات"
        subtitle="فواتير، حالات الدفع، وتفاصيل العملاء"
        noHeader
        searchValue={query}
        onSearchChange={setQuery}
        searchPlaceholder="بحث برقم الفاتورة أو العميل..."
        commandsInlineOnPhone
        onRefresh={refresh}
        refreshing={refreshing}
        contentStyle={tablet ? { flex: 1 } : undefined}
        filters={
          <View style={styles.filterActions}>
            <AppButton
              title={activeFilterCount > 0 ? `الفلاتر (${numberText(activeFilterCount)})` : 'الفلاتر'}
              variant={activeFilterCount > 0 ? 'secondary' : 'outline'}
              size="sm"
              style={styles.filterBtn}
              icon={<MaterialIcons name="tune" size={16} color={activeFilterCount > 0 ? c.onPrimary : c.text} />}
              onPress={() => setFilterOpen(true)}
            />
            {activeFilterCount > 0 ? (
              <AppButton
                title="مسح"
                variant="ghost"
                size="sm"
                style={styles.clearBtn}
                onPress={() => setFilters({ ...EMPTY_SALES_LIST_FILTERS })}
              />
            ) : null}
          </View>
        }
        hero={{
          eyebrow: 'الإيرادات',
          title: 'المبيعات',
          subtitle: 'فواتير، حالات الدفع، وتفاصيل العملاء',
          stats: heroStats,
          compact: true,
        }}
      >
        {!hasBranchScope ? (
          <AppEmptyState
            icon="storefront"
            title={t('اختر فرعاً لعرض المبيعات', 'Select a branch to view sales')}
            message={
              branches.length === 0
                ? t(
                    'لا توجد فروع نشطة بعد. أنشئ فرعاً أولاً ثم اختره لعرض فواتير المبيعات.',
                    'No active branches yet. Create and select a branch first to view sales invoices.',
                  )
                : t(
                    'شاشة المبيعات مرتبطة بفرع محدد. اختر الفرع من القائمة العلوية أو من الإعدادات.',
                    'Sales are scoped to a branch. Select a branch from the header switcher or settings.',
                  )
            }
            ctaLabel={branches.length === 0 ? t('إدارة الفروع', 'Manage Branches') : t('اختيار فرع', 'Select Branch')}
            onCtaPress={() =>
              navigation.navigate(
                'MoreTab',
                branches.length === 0 ? { screen: 'BranchesList' } : { screen: 'Settings' },
              )
            }
          />
        ) : (
        <MasterDetailLayout
          emptyTitle="اختر فاتورة"
          emptyMessage="اختر فاتورة من القائمة لمراجعة الأصناف والمدفوعات دون مغادرة الشاشة."
          master={
            <ResourceList
              data={items}
              loading={loading}
              refreshing={refreshing}
              error={error}
              onRefresh={refresh}
              onEndReached={loadMore}
              emptyTitle="لا توجد مبيعات"
              keyExtractor={(item, index) => `sale-${String(item.id ?? index)}-${index}`}
              renderItem={({ item }) => {
                const sale = item as Sale;
                return (
                  <SaleInvoiceCard
                    sale={sale}
                    selected={tablet && selectedId === Number(sale.id)}
                    onPress={() => openSale(sale)}
                  />
                );
              }}
            />
          }
          detail={
            selectedId != null ? (
              <SaleDetail
                key={selectedId}
                id={selectedId}
                invoice={selectedInvoice}
                navigation={navigation}
                embedded
                onBack={() => setSelectedId(null)}
              />
            ) : null
          }
        />
        )}
      </ListScreenLayout>

      <SalesFiltersSheet
        visible={filterOpen}
        filters={filters}
        onClose={() => setFilterOpen(false)}
        onApply={setFilters}
      />
    </>
  );
}

const styles = StyleSheet.create({
  filterActions: { ...flexRow, alignItems: 'center', gap: spacing.xs },
  filterBtn: { minHeight: 44 },
  clearBtn: { minHeight: 44, paddingHorizontal: spacing.sm },
});
