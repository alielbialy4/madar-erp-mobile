import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { couponsAPI } from '@/api/coupons';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { ResourceList } from '@/components/lists';
import { AppButton, AppDateRangePicker, AppSelect } from '@/components/ui';
import { EntityRow } from '@/components/madar';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { hasPermission } from '@/utils/permissions';
import { calendarDateText, money } from '@/utils/format';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import type { Coupon } from '@/types/api';

const ACTIVE_OPTIONS = [
  { label: 'كل الحالات', value: '' },
  { label: 'نشط', value: '1' },
  { label: 'غير نشط', value: '0' },
];

const SORT_OPTIONS = [
  { label: 'الأحدث أولاً', value: 'created_at:desc' },
  { label: 'الأقدم أولاً', value: 'created_at:asc' },
  { label: 'الأكثر استخداماً', value: 'used_count:desc' },
  { label: 'الكود (أ-ي)', value: 'code:asc' },
];

export function CouponsScreen({ navigation }: { navigation: any }) {
  const user = useAuthStore((s) => s.user);
  const branches = useBranchStore((s) => s.branches);
  const viewMode = useBranchStore((s) => s.viewMode);
  const canManage = hasPermission(user, ['manage_coupons', 'manage_settings']);

  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortChoice, setSortChoice] = useState('created_at:desc');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const debounced = useDebouncedValue(query);

  const activeFilterCount = useMemo(
    () =>
      [
        activeFilter,
        viewMode === 'global' ? branchFilter : '',
        fromDate,
        toDate,
        sortChoice !== 'created_at:desc' ? sortChoice : '',
      ].filter(Boolean).length,
    [activeFilter, branchFilter, fromDate, sortChoice, toDate, viewMode],
  );

  const params = useMemo(() => {
    const [sort_by, sort_dir] = sortChoice.split(':');
    return {
      ...(debounced ? { search: debounced } : {}),
      ...(activeFilter !== '' ? { is_active: activeFilter === '1' } : {}),
      ...(viewMode === 'global' && branchFilter ? { branch_id: branchFilter } : {}),
      ...(fromDate ? { from_date: fromDate } : {}),
      ...(toDate ? { to_date: toDate } : {}),
      sort_by,
      sort_dir,
      per_page: 30,
    };
  }, [activeFilter, branchFilter, debounced, fromDate, sortChoice, toDate, viewMode]);

  const clearFilters = () => {
    setQuery('');
    setActiveFilter('');
    setBranchFilter('');
    setFromDate('');
    setToDate('');
    setSortChoice('created_at:desc');
  };

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<Coupon & Record<string, unknown>>(
    couponsAPI.list as never,
    params,
  );
  useFocusRefresh(refresh);

  return (
    <ListScreenLayout
      title="الكوبونات"
      subtitle="التحقق في POS يتطلب شبكة؛ إدارة أكواد الخصم والشروط"
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث بالكود أو الاسم..."
      onBack={navigation.goBack}
      onRefresh={refresh}
      refreshing={refreshing}
      fab={canManage ? { onPress: () => navigation.navigate('CouponForm', {}), label: 'كوبون جديد' } : undefined}
      filters={
        <View style={styles.filterRow}>
          <AppButton
            title={activeFilterCount > 0 ? `الفلاتر (${activeFilterCount})` : 'الفلاتر'}
            size="sm"
            variant={activeFilterCount > 0 ? 'secondary' : 'outline'}
            onPress={() => setFiltersOpen(true)}
          />
          {activeFilterCount > 0 || query.trim() ? (
            <AppButton title="مسح" size="sm" variant="outline" onPress={clearFilters} />
          ) : null}
        </View>
      }
      hero={{
        eyebrow: 'التسويق',
        title: 'الكوبونات',
        subtitle: 'إنشاء ومتابعة أكواد الخصم والصلاحية لكل الفروع',
        compact: true,
        stats: [{ label: 'الكوبونات', value: items.length }],
        actions: (
          <View style={styles.filterRow}>
            {canManage ? <AppButton title="+ كوبون جديد" size="sm" onPress={() => navigation.navigate('CouponForm', {})} /> : null}
            <AppButton title="تقرير الكوبونات" size="sm" variant="secondary" onPress={() => navigation.navigate('ReportViewer', { reportId: 'marketing-coupons' })} />
          </View>
        ),
      }}
    >
      <ResourceList
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={refresh}
        onEndReached={loadMore}
        emptyTitle="لا توجد كوبونات"
        emptyCtaLabel={canManage ? 'كوبون جديد' : undefined}
        onEmptyCta={canManage ? () => navigation.navigate('CouponForm', {}) : undefined}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item, index }) => {
          const branchName = item.branch_id
            ? branches.find((b) => String(b.id) === String(item.branch_id))?.name ?? String(item.branch_id)
            : 'كل الفروع';
          const subtitle = [
            item.type === 'percentage' ? `نسبة ${item.value}%` : `خصم ${money(item.value)}`,
            item.min_order_amount ? `حد أدنى ${money(item.min_order_amount)}` : null,
            branchName,
          ].filter(Boolean).join(' · ');
          const meta = [
            item.max_uses ? `الاستخدام: ${item.used_count ?? 0}/${item.max_uses}` : `الاستخدام: ${item.used_count ?? 0}`,
            item.expires_at ? `ينتهي ${calendarDateText(item.expires_at)}` : null,
          ].filter(Boolean).join(' · ');
          return (
            <EntityRow
              primary={`${item.name} (${item.code})`}
              secondary={subtitle}
              meta={meta}
              badgeLabel={item.is_active === false ? 'غير نشط' : 'نشط'}
              badgeTone={item.is_active === false ? 'warning' : 'success'}
              showDivider={index < items.length - 1}
              onPress={() => navigation.navigate('CouponForm', { id: String(item.id) })}
            />
          );
        }}
      />
      <AppBottomSheet visible={filtersOpen} onClose={() => setFiltersOpen(false)} title="تصفية الكوبونات" size="form">
        <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
          <AppSelect label="الحالة" value={activeFilter} options={ACTIVE_OPTIONS} onChange={setActiveFilter} />
          {viewMode === 'global' ? (
            <AppSelect
              label="الفرع"
              value={branchFilter}
              options={[{ label: 'كل الفروع', value: '' }, ...branches.map((b) => ({ label: b.name, value: String(b.id) }))]}
              onChange={setBranchFilter}
            />
          ) : null}
          <AppSelect label="الترتيب" value={sortChoice} options={SORT_OPTIONS} onChange={setSortChoice} />
          <AppDateRangePicker
            title="فترة الانتهاء / الإنشاء"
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
    </ListScreenLayout>
  );
}

const styles = {
  filterRow: {
    ...flexRow,
    flexWrap: 'wrap' as const,
    gap: spacing.xs,
  },
};
