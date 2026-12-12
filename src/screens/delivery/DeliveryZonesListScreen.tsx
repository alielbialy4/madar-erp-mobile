import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { deliveryZonesAPI } from '@/api/deliveryZones';
import { ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppChip, AppIcon, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { FinancialValue, MadarSurface } from '@/components/madar';
import { useToast } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { useColors } from '@/hooks/useColors';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { useListResource } from '@/hooks/useListResource';
import { usePermissions } from '@/hooks/usePermissions';
import { useBranchStore } from '@/store/branchStore';
import { normalizeApiError } from '@/utils/errors';
import { asText, money, numberText } from '@/utils/format';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

export function DeliveryZonesListScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const twoCol = width >= 960;
  const toast = useToast();
  const { can } = usePermissions();
  const canManage = can(['manage_deliveries', 'access_admin_routes']);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const branches = useBranchStore((s) => s.branches);
  const isGlobalView = viewMode === 'global' || !activeBranch?.id;

  const [query, setQuery] = useState('');
  const [branchFilterId, setBranchFilterId] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const debounced = useDebouncedValue(query);

  const params = useMemo(
    () => ({
      per_page: 50,
      ...(debounced.trim() ? { search: debounced.trim() } : {}),
      ...(isGlobalView && branchFilterId ? { branch_id: branchFilterId } : {}),
      ...(activeFilter !== '' ? { is_active: activeFilter === '1' } : {}),
    }),
    [activeFilter, branchFilterId, debounced, isGlobalView],
  );

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<Record<string, unknown>>(
    deliveryZonesAPI.getAll as never,
    params,
  );
  useFocusRefresh(refresh);

  const zoneStats = useMemo(() => {
    const total = items.length;
    const activeCount = items.filter((z) => z.is_active !== false).length;
    const avgFee =
      total > 0
        ? items.reduce((sum, z) => sum + Number(z.delivery_fee ?? 0), 0) / total
        : 0;
    return [
      { label: 'إجمالي المناطق', value: numberText(total) },
      { label: 'نشطة', value: numberText(activeCount), tone: 'success' as const },
      { label: 'متوسط الرسوم', value: money(avgFee) },
    ];
  }, [items]);

  const clearFilters = () => {
    setQuery('');
    setBranchFilterId('');
    setActiveFilter('');
  };

  return (
    <ListScreenLayout
      title="مناطق التوصيل"
      subtitle="المناطق الجغرافية ورسوم التوصيل"
      noHeader
      onBack={navigation.goBack}
      commandsInlineOnPhone
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث باسم المنطقة..."
      onRefresh={refresh}
      refreshing={refreshing}
      filters={
        <View style={[flexRow, { gap: spacing.xs, flexWrap: 'wrap', alignItems: 'center' }]}>
          <AppChip label="الكل" active={activeFilter === ''} onPress={() => setActiveFilter('')} />
          <AppChip label="نشطة" active={activeFilter === '1'} onPress={() => setActiveFilter('1')} />
          <AppChip label="معطلة" active={activeFilter === '0'} onPress={() => setActiveFilter('0')} />
          {isGlobalView && branches.length > 1 ? (
            <View style={{ minWidth: 160 }}>
              <AppSelect
                value={branchFilterId}
                options={[
                  { label: 'كل الفروع', value: '' },
                  ...branches.map((b) => ({ label: b.name, value: String(b.id) })),
                ]}
                onChange={setBranchFilterId}
              />
            </View>
          ) : null}
          {activeFilter || branchFilterId || query.trim() ? (
            <AppButton title="مسح" size="sm" variant="ghost" onPress={clearFilters} />
          ) : null}
        </View>
      }
      hero={{
        eyebrow: 'التوصيل',
        title: 'مناطق التوصيل',
        subtitle: 'النطاقات الجغرافية ورسوم التوصيل المعتمدة لكل فرع',
        stats: zoneStats,
        actions: canManage ? (
          <AppButton title="منطقة جديدة" leftIcon="add" onPress={() => navigation.navigate('DeliveryZoneForm', {})} />
        ) : undefined,
        compact: true,
      }}
    >
      <ResourceList
        key={twoCol ? 'zones-2col' : 'zones-1col'}
        numColumns={twoCol ? 2 : 1}
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={refresh}
        onEndReached={loadMore}
        emptyTitle="لا توجد مناطق توصيل"
        emptyMessage="أضف مناطق التوصيل ورسومها لتسهيل اختيار المنطقة واحتساب الرسوم عند البيع."
        emptyCtaLabel={canManage ? 'منطقة جديدة' : undefined}
        onEmptyCta={canManage ? () => navigation.navigate('DeliveryZoneForm', {}) : undefined}
        keyExtractor={(row, idx) => String(row.id ?? idx)}
        renderItem={({ item: row }) => {
          const isInactive = row.is_active === false;
          const sub = asText((row.branch as { name?: string } | undefined)?.name ?? row.notes, '');
          return (
            <MadarSurface style={styles.card}>
              <Pressable
                onPress={() => navigation.navigate('DeliveryZoneForm', { id: String(row.id) })}
                style={styles.cardMain}
              >
                <View
                  style={[
                    styles.iconWell,
                    {
                      backgroundColor: isInactive ? c.softWarning : c.softPrimary,
                      borderColor: isInactive ? c.softWarningBorder : c.softPrimaryBorder,
                    },
                  ]}
                >
                  <AppIcon
                    name="place"
                    size={20}
                    color={isInactive ? c.warning : c.primary}
                    weight="duotone"
                  />
                </View>
                <View style={styles.cardCopy}>
                  <View style={styles.cardTitleRow}>
                    <Text style={[styles.cardTitle, { color: c.text }]} numberOfLines={1}>
                      {asText(row.name, 'منطقة')}
                    </Text>
                    <AppBadge
                      label={isInactive ? 'معطلة' : 'نشطة'}
                      tone={isInactive ? 'warning' : 'success'}
                      dot
                    />
                  </View>
                  {sub ? (
                    <Text style={[styles.cardSub, { color: c.textMuted }]} numberOfLines={1}>
                      {sub}
                    </Text>
                  ) : null}
                </View>
                <FinancialValue
                  amount={Number(row.delivery_fee ?? 0)}
                  currency="ج.م"
                  level="value"
                />
              </Pressable>

              {canManage ? (
                <View style={[styles.cardFooter, { borderTopColor: c.borderSubtle }]}>
                  <Text style={[styles.sortHint, { color: c.textMuted }]}>
                    {`ترتيب العرض: ${numberText(Number(row.sort_order ?? 0))}`}
                  </Text>
                  <View style={[flexRow, { gap: spacing.xs }]}>
                    <AppButton
                      title="تعديل"
                      size="sm"
                      variant="secondary"
                      onPress={() => navigation.navigate('DeliveryZoneForm', { id: String(row.id) })}
                    />
                    <AppButton
                      title={isInactive ? 'تفعيل' : 'تعطيل'}
                      size="sm"
                      variant={isInactive ? 'secondary' : 'dangerGhost'}
                      onPress={() => {
                        void deliveryZonesAPI
                          .update(String(row.id), {
                            branch_id: String(row.branch_id ?? activeBranch?.id ?? ''),
                            name: String(row.name ?? ''),
                            delivery_fee: Number(row.delivery_fee ?? 0),
                            is_active: isInactive,
                            sort_order: Number(row.sort_order ?? 0),
                            notes: row.notes != null ? String(row.notes) : null,
                          })
                          .then(() => {
                            toast.success(isInactive ? 'تم تفعيل المنطقة' : 'تم تعطيل المنطقة');
                            void refresh();
                          })
                          .catch((err) => toast.error(normalizeApiError(err).message));
                      }}
                    />
                  </View>
                </View>
              ) : null}
            </MadarSurface>
          );
        }}
      />
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    gap: spacing.sm,
    borderRadius: radius.card,
  },
  cardMain: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.md,
  },
  iconWell: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  cardCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  cardTitleRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs,
  },
  cardTitle: {
    ...textStart,
    flexShrink: 1,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  cardSub: {
    ...textStart,
    fontFamily: fonts.medium,
    fontSize: typography.small,
  },
  cardFooter: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sortHint: {
    ...textStart,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
});
