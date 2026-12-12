import React, { useMemo, useState } from 'react';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { driversAPI } from '@/api/drivers';
import { ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppChip, AppIcon, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { MadarSurface } from '@/components/madar';
import { useToast } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { useColors } from '@/hooks/useColors';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { usePermissions } from '@/hooks/usePermissions';
import { useBranchStore } from '@/store/branchStore';
import { normalizeApiError } from '@/utils/errors';
import { asText, numberText } from '@/utils/format';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

const STATUS_OPTS = [
  { label: 'كل الحالات', value: '' },
  { label: 'متاح', value: 'available' },
  { label: 'مشغول', value: 'busy' },
  { label: 'غير متصل', value: 'offline' },
];

const ACTIVE_OPTS = [
  { label: 'الكل', value: '' },
  { label: 'نشط', value: '1' },
  { label: 'معطل', value: '0' },
];

const COMP_LABEL: Record<string, string> = {
  delivery_fee_only: 'رسوم التوصيل',
  delivery_fee_percentage: 'نسبة من التوصيل',
  fixed_amount_per_order: 'ثابت/طلب',
  fixed_salary: 'راتب ثابت',
  fixed_salary_plus_delivery_fee: 'راتب + رسوم التوصيل',
  fixed_salary_plus_delivery_percentage: 'راتب + نسبة',
  fixed_salary_plus_fixed_per_order: 'راتب + ثابت/طلب',
  manual: 'يدوي',
};

export function DriversListScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const twoCol = width >= 960;
  const toast = useToast();
  const { can } = usePermissions();
  const canManage = can(['manage_drivers', 'access_admin_routes']);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const branches = useBranchStore((s) => s.branches);
  const isGlobalView = viewMode === 'global' || !activeBranch?.id;

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [branchFilterId, setBranchFilterId] = useState('');
  const debounced = useDebouncedValue(query);

  const params = useMemo(
    () => ({
      ...(debounced ? { search: debounced } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(activeFilter !== '' ? { is_active: activeFilter === '1' } : {}),
      ...(isGlobalView && branchFilterId ? { branch_id: branchFilterId } : {}),
      per_page: 50,
    }),
    [activeFilter, branchFilterId, debounced, isGlobalView, statusFilter],
  );

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<Record<string, unknown>>(
    driversAPI.getAll as never,
    params,
  );
  useFocusRefresh(refresh);

  const clearFilters = () => {
    setQuery('');
    setStatusFilter('');
    setActiveFilter('');
    setBranchFilterId('');
  };

  const driverStats = useMemo(() => {
    const total = items.length;
    const availableCount = items.filter(
      (d) => d.is_active !== false && String(d.status ?? 'available') === 'available',
    ).length;
    const busyOrOfflineCount = Math.max(0, total - availableCount);
    return [
      { label: 'إجمالي السائقين', value: numberText(total) },
      { label: 'متاح الآن', value: numberText(availableCount), tone: 'success' as const },
      { label: 'في مهمة / غير متصل', value: numberText(busyOrOfflineCount), tone: busyOrOfflineCount > 0 ? ('warning' as const) : ('default' as const) },
    ];
  }, [items]);

  const selectQuickChip = (nextStatus: string, nextActive: string) => {
    setStatusFilter(nextStatus);
    setActiveFilter(nextActive);
  };

  return (
    <ListScreenLayout
      title="السائقون"
      subtitle="إدارة سائقي التوصيل وحالاتهم ونظام الأجر"
      noHeader
      onBack={navigation.goBack}
      commandsInlineOnPhone
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث باسم السائق أو الهاتف..."
      onRefresh={refresh}
      refreshing={refreshing}
      filters={
        <View style={[flexRow, { gap: spacing.xs, flexWrap: 'wrap', alignItems: 'center' }]}>
          <AppChip
            label="الكل"
            active={!statusFilter && !activeFilter}
            onPress={() => selectQuickChip('', '')}
          />
          <AppChip
            label="متاح"
            active={statusFilter === 'available' && activeFilter !== '0'}
            onPress={() => selectQuickChip('available', '1')}
          />
          <AppChip
            label="مشغول"
            active={statusFilter === 'busy' && activeFilter !== '0'}
            onPress={() => selectQuickChip('busy', '1')}
          />
          <AppChip
            label="غير متصل"
            active={statusFilter === 'offline' && activeFilter !== '0'}
            onPress={() => selectQuickChip('offline', '1')}
          />
          <AppChip
            label="معطل"
            active={activeFilter === '0'}
            onPress={() => selectQuickChip('', activeFilter === '0' ? '' : '0')}
          />
          {isGlobalView && branches.length > 1 ? (
            <View style={{ minWidth: 160 }}>
              <AppSelect
                value={branchFilterId}
                onChange={(v) => setBranchFilterId(v ?? '')}
                options={[
                  { label: 'كل الفروع', value: '' },
                  ...branches.map((b) => ({ label: b.name, value: String(b.id) })),
                ]}
              />
            </View>
          ) : null}
          {statusFilter || activeFilter || branchFilterId || query.trim() ? (
            <AppButton title="مسح" size="sm" variant="ghost" onPress={clearFilters} />
          ) : null}
        </View>
      }
      hero={{
        eyebrow: 'التوصيل',
        title: 'السائقون',
        subtitle: 'حالات سائقي التوصيل وسياسات التسوية والأجور',
        stats: driverStats,
        actions: canManage ? (
          <AppButton title="سائق جديد" leftIcon="add" onPress={() => navigation.navigate('DriverForm', {})} />
        ) : undefined,
        compact: true,
      }}
    >
      <ResourceList
        key={twoCol ? 'drivers-2col' : 'drivers-1col'}
        numColumns={twoCol ? 2 : 1}
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={refresh}
        onEndReached={loadMore}
        emptyTitle="لا يوجد مندوبون"
        emptyMessage="أضف مندوبي التوصيل لربطهم بالطلبات واحتساب الأجور وعهد التحصيل."
        emptyCtaLabel={canManage ? 'مندوب جديد' : undefined}
        onEmptyCta={canManage ? () => navigation.navigate('DriverForm', {}) : undefined}
        keyExtractor={(row, i) => String(row.id ?? i)}
        renderItem={({ item }) => {
          const st = String(item.status ?? 'available');
          const isInactive = item.is_active === false;
          const comp = COMP_LABEL[String(item.compensation_type ?? 'delivery_fee_only')] ?? 'رسوم التوصيل';
          const phone = asText(item.phone, '');
          const subtitleParts = [
            phone ? `\u2066${phone}\u2069` : null,
            item.vehicle_info ? String(item.vehicle_info) : null,
            item.vehicle_plate ? `لوحة \u2066${String(item.vehicle_plate)}\u2069` : null,
          ].filter(Boolean);
          const badgeLabel = isInactive
            ? 'معطل'
            : st === 'available'
              ? 'متاح'
              : st === 'busy'
                ? 'مشغول'
                : 'غير متصل';
          const badgeTone = isInactive
            ? 'danger'
            : st === 'available'
              ? 'success'
              : st === 'busy'
                ? 'warning'
                : 'neutral';
          const wellBg = isInactive
            ? c.softDanger
            : st === 'available'
              ? c.softSuccess
              : st === 'busy'
                ? c.softWarning
                : c.surfaceMuted;
          const wellBorder = isInactive
            ? c.softDangerBorder
            : st === 'available'
              ? c.softSuccessBorder
              : st === 'busy'
                ? c.softWarningBorder
                : c.borderSubtle;
          const wellColor = isInactive
            ? c.danger
            : st === 'available'
              ? c.success
              : st === 'busy'
                ? c.warning
                : c.textMuted;

          return (
            <MadarSurface style={styles.card}>
              <Pressable
                onPress={() =>
                  navigation.navigate('DriverForm', {
                    id: String(item.id),
                    name: String(item.name ?? ''),
                  })
                }
                style={styles.cardMain}
              >
                <View style={[styles.iconWell, { backgroundColor: wellBg, borderColor: wellBorder }]}>
                  <AppIcon name="delivery-dining" size={20} color={wellColor} weight="duotone" />
                </View>
                <View style={styles.cardCopy}>
                  <View style={styles.cardTitleRow}>
                    <Text style={[styles.cardTitle, { color: c.text }]} numberOfLines={1}>
                      {asText(item.name, 'مندوب')}
                    </Text>
                    <AppBadge label={badgeLabel} tone={badgeTone} dot />
                  </View>
                  <Text style={[styles.cardSub, { color: c.textMuted }]} numberOfLines={1}>
                    {subtitleParts.join(' · ') || 'بدون بيانات مركبة'}
                  </Text>
                </View>
              </Pressable>

              <View style={[styles.cardFooter, { borderTopColor: c.borderSubtle }]}>
                <View style={[styles.compPill, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
                  <AppIcon name="payments" size={14} color={c.textMuted} />
                  <Text style={[styles.compText, { color: c.textSecondary }]} numberOfLines={1}>
                    {comp}
                  </Text>
                </View>

                {canManage ? (
                  <View style={[flexRow, { gap: spacing.xs, alignItems: 'center' }]}>
                    {!isInactive && st !== 'busy' ? (
                      <AppButton
                        title={st === 'available' ? 'تحويل لغير متصل' : 'تحويل لمتاح'}
                        size="sm"
                        variant="secondary"
                        onPress={() => {
                          void driversAPI
                            .update(String(item.id), {
                              name: String(item.name ?? ''),
                              phone: String(item.phone ?? ''),
                              branch_id: item.branch_id ? String(item.branch_id) : undefined,
                              status: st === 'available' ? 'offline' : 'available',
                            })
                            .then(() => {
                              toast.success('تم تحديث حالة المندوب');
                              void refresh();
                            })
                            .catch((err) => toast.error(normalizeApiError(err).message));
                        }}
                      />
                    ) : null}
                    <AppButton
                      title={isInactive ? 'تفعيل' : 'تعطيل'}
                      size="sm"
                      variant={isInactive ? 'secondary' : 'dangerGhost'}
                      onPress={() => {
                        void driversAPI
                          .toggleStatus(String(item.id))
                          .then(() => {
                            toast.success(isInactive ? 'تم تفعيل المندوب' : 'تم تعطيل المندوب');
                            void refresh();
                          })
                          .catch((err) => toast.error(normalizeApiError(err).message));
                      }}
                    />
                  </View>
                ) : null}
              </View>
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
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardTitle: {
    ...textStart,
    flex: 1,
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
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  compPill: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xxs + 2,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  compText: {
    ...textStart,
    fontFamily: fonts.bold,
    fontSize: typography.caption,
  },
});
