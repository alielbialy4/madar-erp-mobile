import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { purchaseReturnsAPI, purchasesAPI } from '@/api/purchases';
import { suppliersAPI } from '@/api/suppliers';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppChip, AppDateRangePicker, AppInput, AppSelect } from '@/components/ui';
import { FinancialRow, MadarSurface } from '@/components/madar';
import { AppEmptyState, AppLoadingState } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { docRowTitle } from '@/components/inventory/ResourceListScreen';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { usePermissions } from '@/hooks/usePermissions';
import { useAuthStore } from '@/store/authStore';
import { hasFeature } from '@/utils/permissions';
import { extractArray } from '@/utils/data';
import { asText, calendarDateText, dateText, numberText } from '@/utils/format';
import { statusTone } from '@/utils/statusTone';
import { spacing } from '@/constants/spacing';
import { flexRow } from '@/constants/layout';
import type { ListParams } from '@/types/api';
import type { MoreStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'PurchaseReturnsList'>;

const STATUS_OPTIONS = [
  { label: 'كل الحالات', value: '' },
  { label: 'مكتمل', value: 'completed' },
  { label: 'قيد الانتظار', value: 'pending' },
  { label: 'ملغي', value: 'cancelled' },
];

function returnStatusLabel(status?: string | null): string {
  switch (status) {
    case 'completed':
      return 'مكتمل';
    case 'pending':
      return 'قيد الانتظار';
    case 'cancelled':
      return 'ملغي';
    default:
      return status || 'مكتمل';
  }
}

const SORT_OPTIONS = [
  { label: 'الأحدث أولاً', value: 'created_at:desc' },
  { label: 'الأقدم أولاً', value: 'created_at:asc' },
  { label: 'الأعلى قيمة', value: 'total:desc' },
  { label: 'الأقل قيمة', value: 'total:asc' },
];

export function PurchaseReturnsListScreen({ navigation }: { navigation: Nav }) {
  const { can } = usePermissions();
  const user = useAuthStore((s) => s.user);
  const canCreateReturn = can(['manage_purchases']) && hasFeature(user, 'purchases');

  const [query, setQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [status, setStatus] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [purchaseId, setPurchaseId] = useState('');
  const [sortChoice, setSortChoice] = useState('created_at:desc');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [suppliers, setSuppliers] = useState<{ label: string; value: string }[]>([
    { label: 'كل الموردين', value: '' },
  ]);

  const [createOpen, setCreateOpen] = useState(false);
  const [purchaseSearch, setPurchaseSearch] = useState('');
  const [purchasesLoading, setPurchasesLoading] = useState(false);
  const [recentPurchases, setRecentPurchases] = useState<Record<string, unknown>[]>([]);

  const debounced = useDebouncedValue(query);
  const debouncedPurchaseSearch = useDebouncedValue(purchaseSearch);

  useEffect(() => {
    suppliersAPI
      .getAll({ per_page: 100 })
      .then((res) => {
        const rows = extractArray<{ id: number; name: string }>(res);
        setSuppliers([
          { label: 'كل الموردين', value: '' },
          ...rows.map((s) => ({ label: s.name, value: String(s.id) })),
        ]);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!createOpen) return;
    let alive = true;
    setPurchasesLoading(true);
    purchasesAPI
      .getAll({
        per_page: 30,
        ...(debouncedPurchaseSearch.trim() ? { search: debouncedPurchaseSearch.trim() } : {}),
      })
      .then((res) => {
        if (!alive) return;
        const rows = extractArray<Record<string, unknown>>(res).filter(
          (row) => String(row.status ?? '') !== 'returned' && String(row.status ?? '') !== 'cancelled',
        );
        setRecentPurchases(rows);
      })
      .catch(() => {
        if (alive) setRecentPurchases([]);
      })
      .finally(() => {
        if (alive) setPurchasesLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [createOpen, debouncedPurchaseSearch]);

  const activeFilterCount = useMemo(
    () =>
      [fromDate, toDate, status, supplierId, purchaseId.trim(), sortChoice !== 'created_at:desc' ? sortChoice : ''].filter((v) => Boolean(v)).length,
    [fromDate, purchaseId, sortChoice, status, supplierId, toDate],
  );

  const params = useMemo<ListParams>(() => {
    const [sort_by, sort_dir] = sortChoice.split(':');
    return {
      per_page: 20,
      sort_by,
      sort_dir: sort_dir as 'asc' | 'desc',
      ...(debounced.trim() ? { search: debounced.trim() } : {}),
      ...(fromDate ? { from_date: fromDate } : {}),
      ...(toDate ? { to_date: toDate } : {}),
      ...(status ? { status } : {}),
      ...(supplierId ? { supplier_id: supplierId } : {}),
      ...(purchaseId.trim() ? { purchase_id: purchaseId.trim() } : {}),
    };
  }, [debounced, fromDate, purchaseId, sortChoice, status, supplierId, toDate]);

  const { items, loading, refreshing, error, refresh, loadMore } =
    useListResource<Record<string, unknown>>(purchaseReturnsAPI.getAll, params);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const clearFilters = () => {
    setQuery('');
    setFromDate('');
    setToDate('');
    setStatus('');
    setSupplierId('');
    setPurchaseId('');
    setSortChoice('created_at:desc');
  };

  const openCreatePicker = () => {
    setPurchaseSearch('');
    setCreateOpen(true);
  };

  return (
    <>
      <ListScreenLayout
        title="مرتجعات الشراء"
        subtitle="سجل مرتجعات الموردين والتسويات المخزنية والمالية"
        noHeader
        onBack={navigation.goBack}
        searchValue={query}
        onSearchChange={setQuery}
        searchPlaceholder="رقم المرتجع، الفاتورة أو اسم المورد..."
        commandsInlineOnPhone
        onRefresh={refresh}
        refreshing={refreshing}
        filters={
          <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs + 2, flexGrow: 1 }}>
              {STATUS_OPTIONS.map((opt) => (
                <AppChip
                  key={opt.value || 'all'}
                  label={opt.label}
                  active={status === opt.value}
                  onPress={() => setStatus(opt.value)}
                />
              ))}
            </ScrollView>
            <AppButton
              title={activeFilterCount > 0 ? `الفلاتر (${numberText(activeFilterCount)})` : 'الفلاتر'}
              variant={activeFilterCount > 0 ? 'primary' : 'secondary'}
              size="sm"
              leftIcon="tune"
              onPress={() => setFiltersOpen(true)}
            />
          </View>
        }
        hero={{
          eyebrow: 'المشتريات والموردون',
          title: 'مرتجعات الشراء',
          subtitle: 'مراجعة مرتجعات فواتير الشراء مع التصفية بالتاريخ والمورد والحالة',
          stats: [{ label: 'النتائج المعروضة', value: numberText(items.length) }],
          actions: canCreateReturn ? (
            <AppButton title="إنشاء مرتجع" leftIcon="add" variant="primary" size="sm" onPress={openCreatePicker} />
          ) : undefined,
          compact: true,
        }}
        fab={canCreateReturn ? { label: 'إنشاء مرتجع', icon: 'add', onPress: openCreatePicker } : undefined}
      >
        <ResourceList
          data={items}
          loading={loading}
          refreshing={refreshing}
          error={error}
          onRefresh={refresh}
          onEndReached={loadMore}
          emptyTitle="لا توجد مرتجعات شراء"
          emptyCtaLabel={canCreateReturn ? 'إنشاء مرتجع' : undefined}
          onEmptyCta={canCreateReturn ? openCreatePicker : undefined}
          keyExtractor={(item, index) => `${String(item.id ?? 'ret')}-${index}`}
          renderItem={({ item }) => {
            const rawTotal = Number(item.total_amount ?? item.total ?? 0);
            const st = String(item.status ?? 'completed');
            const supplierObj = item.supplier as Record<string, unknown> | undefined;
            const purchaseObj = item.purchase as Record<string, unknown> | undefined;
            const supplierName = asText(supplierObj?.name ?? item.supplier_name, '');
            const invNo = asText(purchaseObj?.invoice_number ?? item.purchase_invoice_number, '');
            const dateStr = item.return_date
              ? calendarDateText(String(item.return_date))
              : item.created_at
                ? dateText(String(item.created_at))
                : '';
            return (
              <FinancialRow
                primary={docRowTitle(item, 'مرتجع شراء')}
                secondary={
                  [
                    supplierName || null,
                    invNo ? `فاتورة \u2066${invNo}\u2069` : null,
                    dateStr || null,
                  ]
                    .filter(Boolean)
                    .join(' • ')
                }
                meta={item.reason ? String(item.reason) : undefined}
                amount={rawTotal}
                currency="ج.م"
                status={<AppBadge label={returnStatusLabel(st)} tone={statusTone(st)} dot />}
                onPress={() => navigation.navigate('PurchaseReturnDetail', { id: Number(item.id) })}
              />
            );
          }}
        />
      </ListScreenLayout>

      <AppBottomSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="تصفية مرتجعات الشراء"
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
            <AppButton title="تطبيق الفلاتر" onPress={() => setFiltersOpen(false)} style={{ flex: 1.3 }} />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppDateRangePicker
            title="فترة المرتجع"
            fromDate={fromDate}
            toDate={toDate}
            onChangeFrom={setFromDate}
            onChangeTo={setToDate}
            onApplyRange={(from, to) => {
              setFromDate(from);
              setToDate(to);
            }}
          />
          <AppSelect label="الحالة" value={status} options={STATUS_OPTIONS} onChange={setStatus} />
          <AppSelect label="المورد" value={supplierId} options={suppliers} onChange={setSupplierId} />
          <AppSelect label="الترتيب" value={sortChoice} options={SORT_OPTIONS} onChange={setSortChoice} />
          <AppInput
            label="رقم فاتورة الشراء (اختياري)"
            value={purchaseId}
            onChangeText={setPurchaseId}
            keyboardType="number-pad"
          />
        </View>
      </AppBottomSheet>

      <AppBottomSheet
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        title="إنشاء مرتجع شراء"
        subtitle="اختر فاتورة الشراء المراد إرجاع أصناف منها"
        size="form"
        footer={<AppButton title="إغلاق" variant="secondary" onPress={() => setCreateOpen(false)} />}
      >
        <View style={{ gap: spacing.md }}>
          <AppInput
            label="بحث عن فاتورة شراء"
            value={purchaseSearch}
            onChangeText={setPurchaseSearch}
            placeholder="رقم الفاتورة أو اسم المورد..."
          />
          {purchasesLoading ? (
            <AppLoadingState variant="skeleton" skeletonRows={3} />
          ) : recentPurchases.length === 0 ? (
            <AppEmptyState
              title="لا توجد فواتير شراء متاحة للإرجاع"
              message="أنشئ فاتورة شراء مرحّلة أولاً لتتمكن من تسجيل مرتجع عليها."
              ctaLabel="شراء جديد"
              onCtaPress={() => {
                setCreateOpen(false);
                navigation.navigate('CreatePurchase');
              }}
            />
          ) : (
            <MadarSurface padded={false}>
              {recentPurchases.map((p, idx) => {
                const pId = Number(p.id ?? 0);
                const supplierObj = p.supplier as Record<string, unknown> | undefined;
                const invNo = asText(p.invoice_number, `#${pId}`);
                return (
                  <FinancialRow
                    key={String(pId || idx)}
                    primary={`فاتورة \u2066${invNo}\u2069`}
                    secondary={[
                      asText(supplierObj?.name ?? p.supplier_name, 'مورد'),
                      p.purchase_date ? calendarDateText(asText(p.purchase_date, '')) : dateText(asText(p.created_at, '')),
                    ].join('\u200F • \u200F')}
                    amount={Number(p.total ?? 0)}
                    currency="ج.م"
                    onPress={
                      pId
                        ? () => {
                            setCreateOpen(false);
                            navigation.navigate('CreatePurchaseReturn', { purchaseId: pId });
                          }
                        : undefined
                    }
                    showDivider={idx < recentPurchases.length - 1}
                  />
                );
              })}
            </MadarSurface>
          )}
        </View>
      </AppBottomSheet>
    </>
  );
}
