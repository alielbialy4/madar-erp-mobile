import React, { useMemo, useState } from 'react';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { View } from 'react-native';
import { driversAPI } from '@/api/drivers';
import { ListScreenLayout } from '@/components/layout';
import { AppButton, AppSelect } from '@/components/ui';
import { EntityRow } from '@/components/madar';
import { useToast } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { usePermissions } from '@/hooks/usePermissions';
import { useBranchStore } from '@/store/branchStore';
import { normalizeApiError } from '@/utils/errors';
import { asText } from '@/utils/format';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';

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

  return (
    <ListScreenLayout
      title="المندوبون"
      subtitle="إدارة مندوبي التوصيل وحالاتهم ونظام الأجر"
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث باسم المندوب أو الهاتف..."
      onRefresh={refresh}
      refreshing={refreshing}
      filters={
        <View style={{ gap: spacing.xs }}>
          {isGlobalView ? (
            <AppSelect
              label="الفرع"
              value={branchFilterId}
              onChange={(v) => setBranchFilterId(v ?? '')}
              options={[
                { label: 'كل الفروع', value: '' },
                ...branches.map((b) => ({ label: b.name, value: String(b.id) })),
              ]}
            />
          ) : null}
          <View style={[flexRow, { gap: spacing.sm }]}>
            <View style={{ flex: 1 }}>
              <AppSelect
                label="الحالة"
                value={statusFilter || null}
                onChange={(v) => setStatusFilter(v ?? '')}
                options={STATUS_OPTS}
              />
            </View>
            <View style={{ flex: 1 }}>
              <AppSelect
                label="التفعيل"
                value={activeFilter || null}
                onChange={(v) => setActiveFilter(v ?? '')}
                options={ACTIVE_OPTS}
              />
            </View>
          </View>
          {statusFilter || activeFilter || branchFilterId || query.trim() ? (
            <AppButton title="مسح الفلاتر" size="sm" variant="outline" onPress={clearFilters} />
          ) : null}
        </View>
      }
      hero={{
        eyebrow: 'التوصيل',
        title: 'المندوبون',
        subtitle: 'حالات مندوبي التوصيل وسياسات التسوية والأجور',
        actions: canManage ? (
          <AppButton title="+ مندوب جديد" onPress={() => navigation.navigate('DriverForm', {})} />
        ) : undefined,
        compact: true,
      }}
    >
      <ResourceList
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={refresh}
        onEndReached={loadMore}
        emptyTitle="لا يوجد مندوبون"
        emptyCtaLabel={canManage ? 'مندوب جديد' : undefined}
        onEmptyCta={canManage ? () => navigation.navigate('DriverForm', {}) : undefined}
        keyExtractor={(row, i) => String(row.id ?? i)}
        renderItem={({ item }) => {
          const st = String(item.status ?? 'available');
          const comp = COMP_LABEL[String(item.compensation_type ?? 'delivery_fee_only')] ?? '';
          return (
            <View style={{ gap: spacing.xxs }}>
              <EntityRow
                primary={asText(item.name, 'مندوب')}
                secondary={[
                  asText(item.phone, ''),
                  item.vehicle_info ? String(item.vehicle_info) : null,
                  item.vehicle_plate ? `لوحة ${item.vehicle_plate}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                meta={comp}
                badgeLabel={
                  item.is_active === false
                    ? 'معطل'
                    : st === 'available'
                      ? 'متاح'
                      : st === 'busy'
                        ? 'مشغول'
                        : 'غير متصل'
                }
                badgeTone={
                  item.is_active === false
                    ? 'danger'
                    : st === 'available'
                      ? 'success'
                      : st === 'busy'
                        ? 'warning'
                        : 'default'
                }
                onPress={() =>
                  navigation.navigate('DriverForm', {
                    id: String(item.id),
                    name: String(item.name ?? ''),
                  })
                }
              />
              {canManage ? (
                <View style={[flexRow, { gap: spacing.xs, paddingHorizontal: spacing.md, paddingBottom: spacing.xs }]}>
                  <AppButton
                    title={item.is_active === false ? 'تفعيل' : 'تعطيل'}
                    size="sm"
                    variant="outline"
                    onPress={() => {
                      void driversAPI
                        .toggleStatus(String(item.id))
                        .then(() => {
                          toast.success(item.is_active === false ? 'تم تفعيل المندوب' : 'تم تعطيل المندوب');
                          void refresh();
                        })
                        .catch((err) => toast.error(normalizeApiError(err).message));
                    }}
                  />
                  {item.is_active !== false && st !== 'busy' ? (
                    <AppButton
                      title={st === 'available' ? 'تحويل لغير متصل' : 'تحويل لمتاح'}
                      size="sm"
                      variant="ghost"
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
                </View>
              ) : null}
            </View>
          );
        }}
      />
    </ListScreenLayout>
  );
}
