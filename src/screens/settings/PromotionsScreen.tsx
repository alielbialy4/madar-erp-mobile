import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { promotionsAPI } from '@/api/promotions';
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
import { asText, calendarDateText, money } from '@/utils/format';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';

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

export function PromotionsScreen({ navigation }: { navigation: any }) {
  const user = useAuthStore((s) => s.user);
  const branches = useBranchStore((s) => s.branches);
  const viewMode = useBranchStore((s) => s.viewMode);
  const canManage = hasPermission(user, ['manage_promotions']);

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const debounced = useDebouncedValue(query);

  const params = useMemo(
    () => ({
      ...(debounced ? { search: debounced } : {}),
      ...(typeFilter ? { type: typeFilter } : {}),
      ...(activeFilter !== '' ? { is_active: activeFilter === '1' } : {}),
      per_page: 30,
    }),
    [activeFilter, debounced, typeFilter],
  );

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<Record<string, unknown>>(
    promotionsAPI.getAll as never,
    params,
  );
  useFocusRefresh(refresh);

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
        <View style={styles.rowGap}>
          <View style={{ flex: 1 }}>
            <AppSelect label="النوع" value={typeFilter} options={TYPE_OPTIONS} onChange={setTypeFilter} />
          </View>
          <View style={{ flex: 1 }}>
            <AppSelect label="الحالة" value={activeFilter} options={ACTIVE_OPTIONS} onChange={setActiveFilter} />
          </View>
        </View>
      }
      hero={{
        eyebrow: 'التسويق',
        title: 'العروض الترويجية',
        subtitle: 'إدارة الخصومات التلقائية وعروض BOGO وقنوات البيع',
        compact: true,
        stats: [{ label: 'العروض', value: items.length }],
        actions: (
          <View style={styles.rowGap}>
            {canManage ? <AppButton title="+ عرض جديد" size="sm" onPress={() => navigation.navigate('PromotionForm', {})} /> : null}
            <AppButton title="تقرير العروض" size="sm" variant="secondary" onPress={() => navigation.navigate('ReportViewer', { reportId: 'marketing-promotions' })} />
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
        emptyTitle="لا توجد عروض"
        emptyCtaLabel={canManage ? 'عرض جديد' : undefined}
        onEmptyCta={canManage ? () => navigation.navigate('PromotionForm', {}) : undefined}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item, index }) => {
          const typeLabel =
            item.type === 'bogo'
              ? `BOGO (${item.reward_value ?? 100}%)`
              : item.type === 'percentage_discount'
                ? `نسبة ${item.reward_value ?? 0}%`
                : `خصم ${money(item.reward_value ?? 0)}`;
          const bName = item.branch_id
            ? branches.find((b) => String(b.id) === String(item.branch_id))?.name ?? (viewMode === 'global' ? String(item.branch_id) : '')
            : 'كل الفروع';
          const meta = [
            calendarDateText(asText(item.start_date, '')),
            item.end_date ? `→ ${calendarDateText(asText(item.end_date, ''))}` : null,
            bName || null,
          ].filter(Boolean).join(' ');
          return (
            <EntityRow
              primary={asText(item.name)}
              secondary={typeLabel}
              meta={meta}
              badgeLabel={item.is_active ? 'نشط' : 'متوقف'}
              badgeTone={item.is_active ? 'success' : 'danger'}
              showDivider={index < items.length - 1}
              onPress={() => navigation.navigate('PromotionForm', { id: String(item.id) })}
            />
          );
        }}
      />
    </ListScreenLayout>
  );
}

const styles = {
  rowGap: {
    ...flexRow,
    flexWrap: 'wrap' as const,
    gap: spacing.xs,
  },
};
