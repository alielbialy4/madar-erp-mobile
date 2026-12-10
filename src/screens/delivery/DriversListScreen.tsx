import React, { useMemo, useState } from 'react';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { View } from 'react-native';
import { driversAPI } from '@/api/drivers';
import { ListScreenLayout } from '@/components/layout';
import { AppButton, AppSelect } from '@/components/ui';
import { EntityRow } from '@/components/madar';
import { ResourceList } from '@/components/lists';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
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
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const debounced = useDebouncedValue(query);

  const params = useMemo(
    () => ({
      ...(debounced ? { search: debounced } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(activeFilter !== '' ? { is_active: activeFilter === '1' } : {}),
      per_page: 50,
    }),
    [debounced, statusFilter, activeFilter],
  );

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<Record<string, unknown>>(
    driversAPI.getAll as never,
    params,
  );
  useFocusRefresh(refresh);

  return (
    <ListScreenLayout
      title="السائقون"
      subtitle="إدارة السائقين وحالاتهم ونظام الأجر"
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث باسم السائق أو الهاتف..."
      onRefresh={refresh}
      refreshing={refreshing}
      filters={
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
      }
      hero={{
        eyebrow: 'التوصيل',
        title: 'السائقون',
        subtitle: 'حالات السائقين وسياسات التسوية والأجور',
        actions: (
          <AppButton title="+ سائق جديد" onPress={() => navigation.navigate('DriverForm', {})} />
        ),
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
        emptyTitle="لا يوجد سائقون"
        emptyCtaLabel="سائق جديد"
        onEmptyCta={() => navigation.navigate('DriverForm', {})}
        keyExtractor={(row, i) => String(row.id ?? i)}
        renderItem={({ item }) => {
          const st = String(item.status ?? 'available');
          const comp = COMP_LABEL[String(item.compensation_type ?? 'delivery_fee_only')] ?? '';
          return (
            <EntityRow
              primary={asText(item.name, 'سائق')}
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
          );
        }}
      />
    </ListScreenLayout>
  );
}
