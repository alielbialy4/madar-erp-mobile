import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { deliveryZonesAPI } from '@/api/deliveryZones';
import { ListScreenLayout } from '@/components/layout';
import { AppButton, AppSelect } from '@/components/ui';
import { EntityRow } from '@/components/madar';
import { useToast } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { useListResource } from '@/hooks/useListResource';
import { usePermissions } from '@/hooks/usePermissions';
import { useBranchStore } from '@/store/branchStore';
import { normalizeApiError } from '@/utils/errors';
import { asText, money } from '@/utils/format';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';

export function DeliveryZonesListScreen({ navigation }: { navigation: any }) {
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

  return (
    <ListScreenLayout
      title="مناطق التوصيل"
      subtitle="المناطق الجغرافية ورسوم التوصيل"
      onBack={navigation.goBack}
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث باسم المنطقة..."
      onRefresh={refresh}
      refreshing={refreshing}
      filters={
        <View style={[flexRow, { gap: spacing.sm }]}>
          {isGlobalView ? (
            <View style={{ flex: 1 }}>
              <AppSelect
                label="الفرع"
                value={branchFilterId}
                options={[
                  { label: 'كل الفروع', value: '' },
                  ...branches.map((b) => ({ label: b.name, value: String(b.id) })),
                ]}
                onChange={setBranchFilterId}
              />
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            <AppSelect
              label="الحالة"
              value={activeFilter}
              options={[
                { label: 'الكل', value: '' },
                { label: 'نشطة', value: '1' },
                { label: 'معطلة', value: '0' },
              ]}
              onChange={setActiveFilter}
            />
          </View>
        </View>
      }
      hero={{
        eyebrow: 'التوصيل',
        title: 'مناطق التوصيل',
        subtitle: 'رسوم التوصيل وحالة تفعيل كل منطقة',
        actions: canManage ? (
          <AppButton title="+ منطقة جديدة" onPress={() => navigation.navigate('DeliveryZoneForm', {})} />
        ) : undefined,
        compact: true,
      }}
      fab={canManage ? { onPress: () => navigation.navigate('DeliveryZoneForm', {}), label: 'منطقة جديدة' } : undefined}
    >
      <ResourceList
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={refresh}
        onEndReached={loadMore}
        emptyTitle="لا مناطق"
        emptyCtaLabel={canManage ? 'منطقة جديدة' : undefined}
        onEmptyCta={canManage ? () => navigation.navigate('DeliveryZoneForm', {}) : undefined}
        keyExtractor={(row, idx) => String(row.id ?? idx)}
        renderItem={({ item: row }) => (
          <View style={{ gap: spacing.xxs }}>
            <EntityRow
              primary={asText(row.name, 'منطقة')}
              secondary={asText((row.branch as { name?: string } | undefined)?.name ?? row.notes, '') || undefined}
              meta={money(row.delivery_fee ?? 0)}
              badgeLabel={row.is_active === false ? 'معطلة' : 'نشطة'}
              badgeTone={row.is_active === false ? 'warning' : 'success'}
              onPress={() => navigation.navigate('DeliveryZoneForm', { id: String(row.id) })}
            />
            {canManage ? (
              <View style={[flexRow, { paddingHorizontal: spacing.md, paddingBottom: spacing.xs }]}>
                <AppButton
                  title={row.is_active === false ? 'تفعيل' : 'تعطيل'}
                  size="sm"
                  variant="outline"
                  onPress={() => {
                    void deliveryZonesAPI
                      .update(String(row.id), {
                        branch_id: String(row.branch_id ?? activeBranch?.id ?? ''),
                        name: String(row.name ?? ''),
                        delivery_fee: Number(row.delivery_fee ?? 0),
                        is_active: row.is_active === false,
                        sort_order: Number(row.sort_order ?? 0),
                        notes: row.notes != null ? String(row.notes) : null,
                      })
                      .then(() => {
                        toast.success(row.is_active === false ? 'تم تفعيل المنطقة' : 'تم تعطيل المنطقة');
                        void refresh();
                      })
                      .catch((err) => toast.error(normalizeApiError(err).message));
                  }}
                />
              </View>
            ) : null}
          </View>
        )}
      />
    </ListScreenLayout>
  );
}
