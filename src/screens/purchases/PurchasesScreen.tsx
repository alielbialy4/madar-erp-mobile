import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { purchasesAPI } from '@/api/purchases';
import { suppliersAPI } from '@/api/suppliers';
import { inventoryAPI } from '@/api/inventory';
import { AppBottomSheet, ListScreenLayout, MasterDetailLayout } from '@/components/layout';
import { HeroActionChip } from '@/components/layout/HeroActionChip';
import { AppButton, AppDateRangePicker, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { OperationalRow } from '@/components/madar';
import { ResourceList } from '@/components/lists';
import { PurchaseDetail } from '@/screens/purchases/PurchaseDetailScreen';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { useColors } from '@/hooks/useColors';
import { isTablet } from '@/constants/responsive';
import { statusTone } from '@/utils/statusTone';
import { extractArray } from '@/utils/data';
import { calendarDateText, dateText } from '@/utils/format';
import { useBranchStore } from '@/store/branchStore';
import { resolvePurchaseDisplayBadge } from '@/utils/supplierPaymentLabels';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';

type PaymentStatusFilter = '' | 'paid' | 'partial' | 'unpaid' | 'credit';
type ReturnStatusFilter = '' | 'no_returns' | 'partially_returned' | 'returned';

const PAYMENT_STATUS_PILLS: { key: PaymentStatusFilter; label: string }[] = [
  { key: '', label: 'كل الحالات' },
  { key: 'paid', label: 'مدفوعة' },
  { key: 'partial', label: 'مدفوعة جزئياً' },
  { key: 'unpaid', label: 'غير مدفوعة' },
  { key: 'credit', label: 'رصيد دائن' },
];

const RETURN_STATUS_PILLS: { key: ReturnStatusFilter; label: string }[] = [
  { key: '', label: 'الكل' },
  { key: 'no_returns', label: 'بدون مرتجع' },
  { key: 'partially_returned', label: 'مرتجع جزئي' },
  { key: 'returned', label: 'مرتجع كامل' },
];

const SORT_OPTIONS = [
  { label: 'تاريخ الشراء (الأحدث)', value: 'purchase_date:desc' },
  { label: 'تاريخ الشراء (الأقدم)', value: 'purchase_date:asc' },
  { label: 'الإجمالي (الأعلى)', value: 'total:desc' },
  { label: 'الإجمالي (الأقل)', value: 'total:asc' },
  { label: 'رقم الفاتورة', value: 'invoice_number:desc' },
];

export function PurchasesScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const tablet = isTablet(width);
  const viewMode = useBranchStore((s) => s.viewMode);
  const branches = useBranchStore((s) => s.branches);
  const isGlobal = viewMode === 'global';
  const [query, setQuery] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatusFilter>('');
  const [returnStatus, setReturnStatus] = useState<ReturnStatusFilter>('');
  const [branchFilter, setBranchFilter] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortOption, setSortOption] = useState('purchase_date:desc');
  const [filterOpen, setFilterOpen] = useState(false);

  const [suppliers, setSuppliers] = useState<{ id: number; name: string }[]>([]);
  const [warehouses, setWarehouses] = useState<{ id: string; name: string }[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const debounced = useDebouncedValue(query);

  useEffect(() => {
    suppliersAPI
      .getAll({ per_page: 200 })
      .then((res) =>
        setSuppliers(
          extractArray<Record<string, unknown>>(res).map((s) => ({
            id: Number(s.id),
            name: String(s.name ?? ''),
          })),
        ),
      )
      .catch(() => {});
    inventoryAPI
      .warehouses()
      .then((res) =>
        setWarehouses(
          extractArray<Record<string, unknown>>(res).map((w) => ({
            id: String(w.id),
            name: String(w.name ?? ''),
          })),
        ),
      )
      .catch(() => {});
  }, []);

  const [sortBy, sortDir] = sortOption.split(':') as [string, 'asc' | 'desc'];
  const listParams = useMemo(
    () => ({
      per_page: 25,
      sort_by: sortBy || 'purchase_date',
      sort_dir: sortDir || 'desc',
      ...(debounced ? { search: debounced } : {}),
      ...(paymentStatus ? { payment_status: paymentStatus } : {}),
      ...(returnStatus ? { return_status: returnStatus } : {}),
      ...(isGlobal && branchFilter ? { branch_id: branchFilter } : {}),
      ...(supplierId ? { supplier_id: Number(supplierId) } : {}),
      ...(warehouseId ? { warehouse_id: warehouseId } : {}),
      ...(fromDate ? { from_date: fromDate } : {}),
      ...(toDate ? { to_date: toDate } : {}),
    }),
    [branchFilter, debounced, fromDate, isGlobal, paymentStatus, returnStatus, sortBy, sortDir, supplierId, toDate, warehouseId],
  );

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<Record<string, unknown>>(
    purchasesAPI.getAll,
    listParams,
  );

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const activeAdvancedCount =
    (returnStatus ? 1 : 0) +
    (branchFilter ? 1 : 0) +
    (supplierId ? 1 : 0) +
    (warehouseId ? 1 : 0) +
    (fromDate ? 1 : 0) +
    (toDate ? 1 : 0) +
    (sortOption !== 'purchase_date:desc' ? 1 : 0);

  const clearFilters = () => {
    setQuery('');
    setPaymentStatus('');
    setReturnStatus('');
    setBranchFilter('');
    setSupplierId('');
    setWarehouseId('');
    setFromDate('');
    setToDate('');
    setSortOption('purchase_date:desc');
  };

  const openPurchase = (id: number) => {
    if (tablet) {
      setSelectedId(id);
      return;
    }
    navigation.navigate('PurchaseDetail', { id });
  };

  useEffect(() => {
    if (!tablet || items.length === 0) return;
    if (selectedId == null || !items.some((it) => Number(it.id) === selectedId)) {
      setSelectedId(Number(items[0].id));
    }
  }, [tablet, items, selectedId]);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        filterRow: { ...flexRow, alignItems: 'center', gap: spacing.xs, paddingVertical: 2 },
        pill: {
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.xs,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: c.borderSubtle,
          backgroundColor: c.surface,
        },
        pillActive: {
          borderColor: c.primary,
          backgroundColor: c.softPrimary,
        },
        pillText: {
          fontSize: typography.small,
          fontFamily: fonts.medium,
          color: c.textMuted,
        },
        pillTextActive: {
          color: c.primary,
          fontFamily: fonts.bold,
        },
        sheetLabel: {
          color: c.textMuted,
          fontSize: typography.small,
          fontFamily: fonts.bold,
          marginBottom: spacing.xs,
        },
      }),
    [c],
  );

  return (
    <ListScreenLayout
      title="المشتريات"
      subtitle="فواتير الشراء ومرتجعاتها"
      noHeader
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث برقم الفاتورة أو المورد..."
      filters={
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {PAYMENT_STATUS_PILLS.map((pill) => {
            const active = paymentStatus === pill.key;
            return (
              <Pressable
                key={pill.key || 'all'}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setPaymentStatus(pill.key)}
                style={[styles.pill, active && styles.pillActive]}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]}>{pill.label}</Text>
              </Pressable>
            );
          })}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: activeAdvancedCount > 0 }}
            onPress={() => setFilterOpen(true)}
            style={[styles.pill, activeAdvancedCount > 0 && styles.pillActive]}
          >
            <Text style={[styles.pillText, activeAdvancedCount > 0 && styles.pillTextActive]}>
              {activeAdvancedCount > 0 ? `تصفية (${activeAdvancedCount})` : 'تصفية'}
            </Text>
          </Pressable>
        </ScrollView>
      }
      onRefresh={refresh}
      refreshing={refreshing}
      contentStyle={tablet ? { flex: 1 } : undefined}
      fab={{ onPress: () => navigation.navigate('CreatePurchase'), label: 'إنشاء شراء' }}
      hero={{
        eyebrow: 'المشتريات',
        title: 'المشتريات',
        subtitle: 'فواتير الشراء ومرتجعاتها',
        stats: [{ label: 'فواتير ظاهرة', value: items.length }],
        compact: true,
        actions: (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            <HeroActionChip label="شراء جديد" icon="add" variant="primary" onPress={() => navigation.navigate('CreatePurchase')} />
            <HeroActionChip label="الموردون" icon="local-shipping" onPress={() => navigation.navigate('Suppliers')} />
            <HeroActionChip label="دفعات الموردين" icon="payments" onPress={() => navigation.navigate('SupplierPayments')} />
            <HeroActionChip label="مرتجعات الشراء" icon="undo" onPress={() => navigation.navigate('PurchaseReturnsList')} />
          </View>
        ),
      }}
    >
      <MasterDetailLayout
        emptyTitle="اختر فاتورة شراء"
        emptyMessage="اختر فاتورة من القائمة لمراجعة الأصناف والمدفوعات دون مغادرة الشاشة."
        master={
          <ResourceList
            data={items}
            loading={loading}
            refreshing={refreshing}
            error={error}
            onRefresh={refresh}
            onEndReached={loadMore}
            emptyTitle="لا توجد مشتريات"
            emptyCtaLabel="إنشاء شراء"
            onEmptyCta={() => navigation.navigate('CreatePurchase')}
            keyExtractor={(item, index) => `purchase-${String(item.id ?? index)}`}
            renderItem={({ item }) => {
              const id = Number(item.id);
              const badge = resolvePurchaseDisplayBadge(item);
              return (
                <OperationalRow
                  primary={String(item.invoice_number ?? item.reference_no ?? `شراء ${item.id}`)}
                  secondary={`${item.purchase_date ? calendarDateText(String(item.purchase_date)) : dateText(String(item.created_at ?? ''))} · ${String((item.supplier as { name?: string } | undefined)?.name ?? item.supplier_name ?? 'مورد')}`}
                  amount={Number(item.total ?? item.subtotal ?? 0)}
                  currency="ج.م"
                  statusLabel={badge.label}
                  statusTone={statusTone(badge.toneKey)}
                  selected={tablet && selectedId === id}
                  onPress={() => openPurchase(id)}
                />
              );
            }}
          />
        }
        detail={
          selectedId != null ? (
            <PurchaseDetail
              key={selectedId}
              id={selectedId}
              navigation={navigation}
              embedded
              onBack={() => {
                setSelectedId(null);
                void refresh();
              }}
            />
          ) : null
        }
      />

      <AppBottomSheet visible={filterOpen} onClose={() => setFilterOpen(false)} title="تصفية المشتريات">
        <View style={{ gap: spacing.md }}>
          <View>
            <Text style={styles.sheetLabel}>حالة المرتجع</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              {RETURN_STATUS_PILLS.map((pill) => {
                const active = returnStatus === pill.key;
                return (
                  <Pressable
                    key={pill.key || 'all-ret'}
                    onPress={() => setReturnStatus(pill.key)}
                    style={[styles.pill, active && styles.pillActive]}
                  >
                    <Text style={[styles.pillText, active && styles.pillTextActive]}>{pill.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          {isGlobal && branches.length > 1 ? (
            <AppSelect
              label="الفرع"
              value={branchFilter || null}
              options={[{ label: 'كل الفروع', value: '' }, ...branches.map((b) => ({ label: b.name, value: String(b.id) }))]}
              onChange={(val) => setBranchFilter(val || '')}
            />
          ) : null}
          <AppSelect
            label="المورد"
            value={supplierId || null}
            options={[{ label: 'كل الموردين', value: '' }, ...suppliers.map((s) => ({ label: s.name, value: String(s.id) }))]}
            onChange={(val) => setSupplierId(val || '')}
          />
          {warehouses.length > 0 ? (
            <AppSelect
              label="المستودع"
              value={warehouseId || null}
              options={[{ label: 'كل المستودعات', value: '' }, ...warehouses.map((w) => ({ label: w.name, value: w.id }))]}
              onChange={(val) => setWarehouseId(val || '')}
            />
          ) : null}
          <AppDateRangePicker
            title="فترة الشراء"
            fromDate={fromDate}
            toDate={toDate}
            onChangeFrom={setFromDate}
            onChangeTo={setToDate}
            onApplyRange={(nextFrom, nextTo) => {
              setFromDate(nextFrom);
              setToDate(nextTo);
            }}
          />
          <AppSelect
            label="الترتيب"
            value={sortOption}
            options={SORT_OPTIONS}
            onChange={(val) => setSortOption(val || 'purchase_date:desc')}
          />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <AppButton
              title="مسح الفلاتر"
              variant="outline"
              style={{ flex: 1 }}
              onPress={() => {
                clearFilters();
                setFilterOpen(false);
              }}
            />
            <AppButton
              title="تطبيق"
              style={{ flex: 1 }}
              onPress={() => setFilterOpen(false)}
            />
          </View>
        </View>
      </AppBottomSheet>
    </ListScreenLayout>
  );
}
