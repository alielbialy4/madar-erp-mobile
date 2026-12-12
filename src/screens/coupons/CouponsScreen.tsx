import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { couponsAPI } from '@/api/coupons';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { ResourceList } from '@/components/lists';
import { AppBadge, AppButton, AppChip, AppIcon, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { AppBanner } from '@/components/feedback';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { hasFeature, hasPermission } from '@/utils/permissions';
import { calendarDateText, money, numberText } from '@/utils/format';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { Coupon } from '@/types/api';

const ACTIVE_OPTIONS = [
  { label: 'كل الحالات', value: '' },
  { label: 'نشط', value: '1' },
  { label: 'غير نشط', value: '0' },
];

const SORT_OPTIONS = [
  { label: 'الأحدث أولاً', value: 'created_at:desc' },
  { label: 'الأقدم أولاً', value: 'created_at:asc' },
  { label: 'الكود (أ-ي)', value: 'code:asc' },
  { label: 'تاريخ الانتهاء', value: 'expires_at:asc' },
];

export function CouponsScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const user = useAuthStore((s) => s.user);
  const branches = useBranchStore((s) => s.branches);
  const viewMode = useBranchStore((s) => s.viewMode);
  const featureAllowed = hasFeature(user, 'coupons');
  const canManage = hasPermission(user, 'manage_coupons') && featureAllowed;

  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [sortChoice, setSortChoice] = useState('created_at:desc');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const debounced = useDebouncedValue(query);

  const advancedFilterCount = useMemo(
    () =>
      [
        viewMode === 'global' ? branchFilter : '',
        sortChoice !== 'created_at:desc' ? sortChoice : '',
      ].filter(Boolean).length,
    [branchFilter, sortChoice, viewMode],
  );

  const hasAnyFilter = Boolean(query.trim() || activeFilter !== '' || advancedFilterCount > 0);

  const params = useMemo(() => {
    const [sort_by, sort_dir] = sortChoice.split(':');
    return {
      ...(debounced ? { search: debounced } : {}),
      ...(activeFilter !== '' ? { is_active: activeFilter === '1' } : {}),
      ...(viewMode === 'global' && branchFilter ? { branch_id: branchFilter } : {}),
      sort_by,
      sort_dir,
      per_page: 30,
    };
  }, [activeFilter, branchFilter, debounced, sortChoice, viewMode]);

  const clearFilters = () => {
    setQuery('');
    setActiveFilter('');
    setBranchFilter('');
    setSortChoice('created_at:desc');
  };

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<Coupon & Record<string, unknown>>(
    couponsAPI.list as never,
    params,
  );
  useFocusRefresh(refresh);

  const activeCount = useMemo(() => items.filter((it) => it.is_active !== false).length, [items]);
  const totalUses = useMemo(
    () => items.reduce((acc, it) => acc + Number(it.used_count ?? 0), 0),
    [items],
  );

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
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {ACTIVE_OPTIONS.map((opt) => (
            <AppChip
              key={opt.value || 'all'}
              label={opt.label}
              active={activeFilter === opt.value}
              onPress={() => setActiveFilter(opt.value)}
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
        eyebrow: 'التسويق وبرامج العملاء',
        title: 'الكوبونات',
        subtitle: 'إنشاء ومتابعة أكواد الخصم والصلاحية لكل الفروع',
        compact: true,
        stats: [
          { label: 'إجمالي الكوبونات', value: items.length },
          { label: 'نشطة', value: activeCount },
          { label: 'مرات الاستخدام', value: totalUses },
        ],
        actions: (
          <View style={styles.filterRow}>
            {canManage ? (
              <AppButton
                title="كوبون جديد"
                size="sm"
                leftIcon="add"
                onPress={() => navigation.navigate('CouponForm', {})}
              />
            ) : null}
            <AppButton
              title="تقرير الكوبونات"
              size="sm"
              variant="secondary"
              leftIcon="assessment"
              onPress={() => navigation.navigate('ReportViewer', { reportId: 'marketing-coupons' })}
            />
          </View>
        ),
      }}
    >
      {!featureAllowed ? (
        <AppBanner tone="warning" message="ميزة الكوبونات غير مفعّلة في باقة الاشتراك الحالية." />
      ) : null}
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
          const discountLabel =
            item.type === 'percentage' ? `\u2066${numberText(item.value)}%\u2069 خصم` : `خصم ${money(item.value)}`;
          const subtitle = [
            item.min_order_amount ? `حد أدنى ${money(item.min_order_amount)}` : 'بدون حد أدنى',
            branchName,
          ]
            .filter(Boolean)
            .join('\u200F · \u200F');
          const meta = [
            item.max_uses
              ? `الاستخدام: \u2066${numberText(item.used_count ?? 0)} / ${numberText(item.max_uses)}\u2069`
              : `الاستخدام: ${numberText(item.used_count ?? 0)}`,
            item.expires_at ? `ينتهي ${calendarDateText(item.expires_at)}` : 'مفتوح المدة',
          ]
            .filter(Boolean)
            .join('\u200F · \u200F');
          const isActive = item.is_active !== false;

          return (
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate('CouponForm', { id: String(item.id) })}
              style={({ pressed }) => [
                styles.couponRow,
                { backgroundColor: c.surface, borderBottomColor: c.borderSubtle },
                index === items.length - 1 && { borderBottomWidth: 0 },
                pressed && { opacity: 0.92 },
              ]}
            >
              <View style={[styles.iconBox, { backgroundColor: c.softPrimary, borderColor: c.accentBorder }]}>
                <AppIcon name="local-offer" size={20} color={c.accent} weight="duotone" />
              </View>
              <View style={styles.mainCol}>
                <View style={styles.titleRow}>
                  <Text style={[styles.titleText, { color: c.text }]} numberOfLines={1}>
                    {String(item.name ?? '')}
                  </Text>
                  <View style={[styles.codePill, { backgroundColor: c.surfaceMuted, borderColor: c.borderStrong }]}>
                    <Text style={[styles.codeText, { color: c.text }]}>{`\u2066${String(item.code ?? '')}\u2069`}</Text>
                  </View>
                </View>
                <Text style={[styles.subText, { color: c.textMuted }]} numberOfLines={1}>
                  {subtitle}
                </Text>
                <Text style={[styles.metaText, { color: c.textCaption }]} numberOfLines={1}>
                  {meta}
                </Text>
              </View>
              <View style={styles.endCol}>
                <Text style={[styles.discountText, { color: c.accent }]}>{discountLabel}</Text>
                <AppBadge label={isActive ? 'نشط' : 'غير نشط'} tone={isActive ? 'success' : 'warning'} dot />
              </View>
            </Pressable>
          );
        }}
      />
      <AppBottomSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="تصفية الكوبونات"
        size="form"
        footer={
          <View style={styles.filterRow}>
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
        </View>
      </AppBottomSheet>
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  filterRow: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  couponRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  mainCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  titleRow: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  titleText: {
    ...textStart,
    fontFamily: fonts.bold,
    fontWeight: '700',
    fontSize: typography.body,
  },
  codePill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  codeText: {
    fontFamily: fonts.bold,
    fontSize: typography.tiny,
  },
  subText: {
    ...textStart,
    fontFamily: fonts.medium,
    fontSize: typography.small,
  },
  metaText: {
    ...textStart,
    fontFamily: fonts.regular,
    fontSize: typography.tiny,
  },
  endCol: {
    alignItems: 'flex-end',
    gap: 6,
    flexShrink: 0,
  },
  discountText: {
    ...textStart,
    fontFamily: fonts.extraBold,
    fontWeight: '800',
    fontSize: typography.body,
  },
});
