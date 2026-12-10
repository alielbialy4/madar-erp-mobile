import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { branchesManageAPI } from '@/api/branchesManage';
import { kitchenStationsAPI } from '@/api/kitchenStations';
import { HeroActionChip, ListScreenLayout } from '@/components/layout';
import { ResourceList } from '@/components/lists';
import { AppBadge, AppButton, AppSelect } from '@/components/ui';
import { EntityRow } from '@/components/madar';
import { useBranchStore } from '@/store/branchStore';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { useListResource } from '@/hooks/useListResource';
import { extractArray } from '@/utils/data';
import { asText, numberText } from '@/utils/format';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import type { ApiEnvelope } from '@/types/api';
import type { BranchManageRow } from '@/types/branches';

export function KitchenStationsListScreen({ navigation }: { navigation: any }) {
  const viewMode = useBranchStore((s) => s.viewMode);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [filterBranchId, setFilterBranchId] = useState('');
  const [branchOpts, setBranchOpts] = useState<{ label: string; value: string }[]>([
    { label: 'كل الفروع', value: '' },
  ]);

  useEffect(() => {
    if (viewMode !== 'global') return;
    branchesManageAPI
      .list({ per_page: 100 } as never)
      .then((res) => {
        const list = extractArray<BranchManageRow>(res);
        setBranchOpts([
          { label: 'كل الفروع', value: '' },
          ...list.map((b) => ({ label: b.name, value: String(b.id) })),
        ]);
      })
      .catch(() => {});
  }, [viewMode]);

  const debounced = useDebouncedValue(query);
  const params = useMemo(
    () => ({
      ...(debounced.trim() ? { search: debounced.trim() } : {}),
      ...(activeFilter === 'active' ? { is_active: true } : {}),
      ...(activeFilter === 'inactive' ? { is_active: false } : {}),
      ...(viewMode === 'global' && filterBranchId ? { branch_id: filterBranchId } : {}),
    }),
    [activeFilter, debounced, filterBranchId, viewMode],
  );

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<Record<string, unknown>>(
    (p) => kitchenStationsAPI.list(p) as Promise<ApiEnvelope<Record<string, unknown>[]>>,
    params,
  );
  useFocusRefresh(refresh);

  const hasActiveFilters = Boolean(
    query.trim() || activeFilter !== 'all' || (viewMode === 'global' && filterBranchId),
  );

  const resetFilters = () => {
    setQuery('');
    setActiveFilter('all');
    setFilterBranchId('');
  };

  return (
    <ListScreenLayout
      title="محطات المطبخ"
      subtitle="تصفية KDS وتوجيه الطباعة"
      noHeader
      commandsInlineOnPhone
      onBack={navigation.goBack}
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث باسم المحطة أو الكود..."
      onRefresh={refresh}
      refreshing={refreshing}
      filters={
        <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs, alignItems: 'flex-end' }}>
          <View style={{ minWidth: 140 }}>
            <AppSelect
              label="الحالة"
              value={activeFilter}
              onChange={(v) => setActiveFilter((v as 'all' | 'active' | 'inactive') || 'all')}
              options={[
                { label: 'كل الحالات', value: 'all' },
                { label: 'نشطة', value: 'active' },
                { label: 'معطلة', value: 'inactive' },
              ]}
            />
          </View>
          {viewMode === 'global' ? (
            <View style={{ minWidth: 160 }}>
              <AppSelect
                label="الفرع"
                value={filterBranchId}
                onChange={setFilterBranchId}
                options={branchOpts}
              />
            </View>
          ) : null}
          {hasActiveFilters ? (
            <AppButton title="مسح" size="sm" variant="outline" onPress={resetFilters} />
          ) : null}
        </View>
      }
      hero={{
        eyebrow: 'المطبخ',
        title: 'محطات المطبخ',
        subtitle: activeBranch?.name ?? 'تصفية شاشة المطبخ وتوجيه الطابعات الحرارية',
        compact: true,
        stats: [{ label: 'المحطات', value: items.length }],
        actions: (
          <HeroActionChip
            label="محطة جديدة"
            icon="add"
            onPress={() =>
              navigation.navigate('KitchenStationForm', {
                branchId: viewMode === 'global' ? filterBranchId || undefined : activeBranch?.id,
              })
            }
          />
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
        emptyTitle="لا توجد محطات مطبخ"
        emptyCtaLabel="محطة جديدة"
        onEmptyCta={() => navigation.navigate('KitchenStationForm', {})}
        keyExtractor={(row, idx) => String(row.id ?? idx)}
        renderItem={({ item, index }) => {
          const sla = item.sla_minutes != null ? `SLA ${numberText(item.sla_minutes)} د` : 'SLA 15 د';
          const printer = item.printer_name ? `طابعة: ${String(item.printer_name)}` : null;
          const secondary = [asText(item.code, ''), sla, printer].filter(Boolean).join(' · ');
          const colorHex = typeof item.color === 'string' && item.color ? item.color : null;
          return (
            <EntityRow
              primary={asText(item.name, 'محطة')}
              secondary={secondary || undefined}
              meta={item.notes ? String(item.notes) : undefined}
              fallback={
                colorHex ? (
                  <View
                    style={{
                      width: 14,
                      height: 14,
                      borderRadius: 7,
                      backgroundColor: colorHex,
                    }}
                  />
                ) : undefined
              }
              badgeLabel={item.is_active === false ? 'معطلة' : 'نشطة'}
              badgeTone={item.is_active === false ? 'warning' : 'success'}
              showDivider={index < items.length - 1}
              onPress={() =>
                navigation.navigate('KitchenStationForm', {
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
