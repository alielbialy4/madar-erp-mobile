import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { couponsAPI } from '@/api/coupons';
import { ListScreenLayout } from '@/components/layout';
import { ResourceList } from '@/components/lists';
import { AppButton, AppSelect } from '@/components/ui';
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

export function CouponsScreen({ navigation }: { navigation: any }) {
  const user = useAuthStore((s) => s.user);
  const branches = useBranchStore((s) => s.branches);
  const viewMode = useBranchStore((s) => s.viewMode);
  const canManage = hasPermission(user, ['manage_coupons', 'manage_settings']);

  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const debounced = useDebouncedValue(query);

  const params = useMemo(
    () => ({
      ...(debounced ? { search: debounced } : {}),
      ...(activeFilter !== '' ? { is_active: activeFilter === '1' } : {}),
      ...(viewMode === 'global' && branchFilter ? { branch_id: branchFilter } : {}),
      per_page: 30,
    }),
    [activeFilter, branchFilter, debounced, viewMode],
  );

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
          <View style={{ flex: 1 }}>
            <AppSelect label="الحالة" value={activeFilter} options={ACTIVE_OPTIONS} onChange={setActiveFilter} />
          </View>
          {viewMode === 'global' ? (
            <View style={{ flex: 1 }}>
              <AppSelect
                label="الفرع"
                value={branchFilter}
                options={[{ label: 'كل الفروع', value: '' }, ...branches.map((b) => ({ label: b.name, value: String(b.id) }))]}
                onChange={setBranchFilter}
              />
            </View>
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
