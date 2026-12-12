import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { promotionsAPI } from '@/api/promotions';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { ResourceList } from '@/components/lists';
import { AppBadge, AppButton, AppChip, AppDateRangePicker, AppIcon, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { hasPermission } from '@/utils/permissions';
import { asText, calendarDateText, money, numberText } from '@/utils/format';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

const TYPE_OPTIONS = [
  { label: 'كل الأنواع', value: '' },
  { label: 'نسبة خصم', value: 'percentage_discount' },
  { label: 'مبلغ ثابت', value: 'fixed_discount' },
  { label: 'اشترِ واحصل (BOGO)', value: 'bogo' },
];

const ACTIVE_OPTIONS = [
  { label: 'كل الحالات', value: '' },
  { label: 'نشط', value: '1' },
  { label: 'متوقف', value: '0' },
];

const SORT_OPTIONS = [
  { label: 'الأعلى أولوية', value: 'priority:desc' },
  { label: 'الأحدث أولاً', value: 'created_at:desc' },
  { label: 'الاسم (أ-ي)', value: 'name:asc' },
];

export function PromotionsScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const user = useAuthStore((s) => s.user);
  const branches = useBranchStore((s) => s.branches);
  const viewMode = useBranchStore((s) => s.viewMode);
  const canManage = hasPermission(user, ['manage_promotions']);

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortChoice, setSortChoice] = useState('priority:desc');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const debounced = useDebouncedValue(query);

  const advancedCount = useMemo(
    () =>
      [
        viewMode === 'global' ? branchFilter : '',
        fromDate,
        toDate,
        sortChoice !== 'priority:desc' ? sortChoice : '',
      ].filter(Boolean).length,
    [branchFilter, fromDate, sortChoice, toDate, viewMode],
  );

  const hasAnyFilter = Boolean(query.trim() || typeFilter || activeFilter || advancedCount > 0);

  const params = useMemo(() => {
    const [sort_by, sort_dir] = sortChoice.split(':');
    return {
      ...(debounced ? { search: debounced } : {}),
      ...(typeFilter ? { type: typeFilter } : {}),
      ...(activeFilter !== '' ? { is_active: activeFilter === '1' } : {}),
      ...(viewMode === 'global' && branchFilter ? { branch_id: branchFilter } : {}),
      ...(fromDate ? { from_date: fromDate } : {}),
      ...(toDate ? { to_date: toDate } : {}),
      sort_by,
      sort_dir,
      per_page: 30,
    };
  }, [activeFilter, branchFilter, debounced, fromDate, sortChoice, toDate, typeFilter, viewMode]);

  const clearFilters = () => {
    setQuery('');
    setTypeFilter('');
    setActiveFilter('');
    setBranchFilter('');
    setFromDate('');
    setToDate('');
    setSortChoice('priority:desc');
  };

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<Record<string, unknown>>(
    promotionsAPI.getAll as never,
    params,
  );
  useFocusRefresh(refresh);

  const activeCount = useMemo(() => items.filter((it) => Boolean(it.is_active)).length, [items]);

  return (
    <ListScreenLayout
      title="العروض الترويجية"
      subtitle="تطبيق تلقائي في POS عند استيفاء الشروط"
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث باسم العرض..."
      onBack={navigation.goBack}
      onRefresh={refresh}
      refreshing={refreshing}
      fab={canManage ? { onPress: () => navigation.navigate('PromotionForm', {}), label: 'عرض جديد' } : undefined}
      filters={
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowGap}>
          {ACTIVE_OPTIONS.map((opt) => (
            <AppChip
              key={`st-${opt.value || 'all'}`}
              label={opt.label}
              active={activeFilter === opt.value}
              onPress={() => setActiveFilter(opt.value)}
            />
          ))}
          {TYPE_OPTIONS.slice(1).map((opt) => (
            <AppChip
              key={`tp-${opt.value}`}
              label={opt.label}
              active={typeFilter === opt.value}
              onPress={() => setTypeFilter((prev) => (prev === opt.value ? '' : opt.value))}
            />
          ))}
          <AppChip
            label="الفلاتر"
            count={advancedCount > 0 ? advancedCount : undefined}
            active={advancedCount > 0}
            onPress={() => setFiltersOpen(true)}
          />
          {hasAnyFilter ? <AppChip label="مسح" active={false} onPress={clearFilters} /> : null}
        </ScrollView>
      }
      hero={{
        eyebrow: 'التسويق وبرامج العملاء',
        title: 'العروض الترويجية',
        subtitle: 'إدارة الخصومات التلقائية وعروض BOGO وقنوات البيع',
        compact: true,
        stats: [
          { label: 'إجمالي العروض', value: items.length },
          { label: 'نشطة حالياً', value: activeCount },
        ],
        actions: (
          <View style={styles.rowGap}>
            {canManage ? (
              <AppButton
                title="عرض جديد"
                size="sm"
                leftIcon="add"
                onPress={() => navigation.navigate('PromotionForm', {})}
              />
            ) : null}
            <AppButton
              title="تقرير العروض"
              size="sm"
              variant="secondary"
              leftIcon="assessment"
              onPress={() => navigation.navigate('ReportViewer', { reportId: 'marketing-promotions' })}
            />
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
        emptyTitle="لا توجد عروض ترويجية"
        emptyCtaLabel={canManage ? 'عرض جديد' : undefined}
        onEmptyCta={canManage ? () => navigation.navigate('PromotionForm', {}) : undefined}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item, index }) => {
          const rewardBadge =
            item.type === 'bogo'
              ? `BOGO \u2066(${numberText(item.reward_value ?? 100)}%)\u2069`
              : item.type === 'percentage_discount'
                ? `خصم \u2066${numberText(item.reward_value ?? 0)}%\u2069`
                : `خصم ${money(item.reward_value ?? 0)}`;
          const bName = item.branch_id
            ? branches.find((b) => String(b.id) === String(item.branch_id))?.name ?? (viewMode === 'global' ? String(item.branch_id) : '')
            : 'كل الفروع';
          const dateRange = [
            item.start_date ? calendarDateText(asText(item.start_date, '')) : null,
            item.end_date ? calendarDateText(asText(item.end_date, '')) : null,
          ]
            .filter(Boolean)
            .join(' ← ');
          const meta = [dateRange || null, bName || null, item.priority != null ? `أولوية ${numberText(item.priority)}` : null]
            .filter(Boolean)
            .join('\u200F · \u200F');
          const isActive = Boolean(item.is_active);

          return (
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate('PromotionForm', { id: String(item.id) })}
              style={({ pressed }) => [
                styles.promoRow,
                { backgroundColor: c.surface, borderBottomColor: c.borderSubtle },
                index === items.length - 1 && { borderBottomWidth: 0 },
                pressed && { opacity: 0.92 },
              ]}
            >
              <View style={[styles.iconBox, { backgroundColor: c.softPrimary, borderColor: c.accentBorder }]}>
                <AppIcon name="campaign" size={20} color={c.accent} weight="duotone" />
              </View>
              <View style={styles.mainCol}>
                <Text style={[styles.titleText, { color: c.text }]} numberOfLines={1}>
                  {asText(item.name)}
                </Text>
                <Text style={[styles.metaText, { color: c.textMuted }]} numberOfLines={1}>
                  {meta}
                </Text>
              </View>
              <View style={styles.endCol}>
                <Text style={[styles.rewardText, { color: c.accent }]}>{rewardBadge}</Text>
                <AppBadge label={isActive ? 'نشط' : 'متوقف'} tone={isActive ? 'success' : 'danger'} dot />
              </View>
            </Pressable>
          );
        }}
      />
      <AppBottomSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="تصفية العروض الترويجية"
        size="form"
        footer={
          <View style={styles.rowGap}>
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
          <AppSelect label="النوع" value={typeFilter} options={TYPE_OPTIONS} onChange={setTypeFilter} />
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
        </View>
      </AppBottomSheet>
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  rowGap: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  promoRow: {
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
    gap: 4,
  },
  titleText: {
    ...textStart,
    fontFamily: fonts.bold,
    fontWeight: '700',
    fontSize: typography.body,
  },
  metaText: {
    ...textStart,
    fontFamily: fonts.medium,
    fontSize: typography.small,
  },
  endCol: {
    alignItems: 'flex-end',
    gap: 6,
    flexShrink: 0,
  },
  rewardText: {
    ...textStart,
    fontFamily: fonts.extraBold,
    fontWeight: '800',
    fontSize: typography.body,
  },
});
