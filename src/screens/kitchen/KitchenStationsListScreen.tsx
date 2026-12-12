import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { branchesManageAPI } from '@/api/branchesManage';
import { kitchenStationsAPI } from '@/api/kitchenStations';
import { HeroActionChip, ListScreenLayout } from '@/components/layout';
import { ResourceList } from '@/components/lists';
import { AppButton, AppChip, AppIcon, AppSelect } from '@/components/ui';
import { EntityRow } from '@/components/madar';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { useListResource } from '@/hooks/useListResource';
import { extractArray } from '@/utils/data';
import { asText, numberText } from '@/utils/format';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import type { ApiEnvelope } from '@/types/api';
import type { BranchManageRow } from '@/types/branches';

export function KitchenStationsListScreen({ navigation }: { navigation: any }) {
  const c = useColors();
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

  const heroStats = useMemo(() => {
    let activeCount = 0;
    let withPrinter = 0;
    for (const st of items) {
      if (st.is_active !== false) activeCount += 1;
      if (st.printer_name) withPrinter += 1;
    }
    return [
      { label: 'إجمالي المحطات', value: items.length },
      { label: 'نشطة', value: activeCount, tone: 'success' as const },
      { label: 'مربوطة بطابعة', value: withPrinter, tone: 'default' as const },
    ];
  }, [items]);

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
        <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs, alignItems: 'center' }}>
          {(
            [
              { label: 'الكل', value: 'all' },
              { label: 'نشطة', value: 'active' },
              { label: 'معطلة', value: 'inactive' },
            ] as const
          ).map((pill) => (
            <AppChip
              key={pill.value}
              label={pill.label}
              active={activeFilter === pill.value}
              onPress={() => setActiveFilter(pill.value)}
            />
          ))}
          {viewMode === 'global' ? (
            <View style={{ minWidth: 160 }}>
              <AppSelect
                value={filterBranchId}
                onChange={setFilterBranchId}
                options={branchOpts}
              />
            </View>
          ) : null}
          {hasActiveFilters ? (
            <AppButton title="مسح" size="sm" variant="ghost" onPress={resetFilters} />
          ) : null}
        </View>
      }
      hero={{
        eyebrow: 'المطبخ',
        title: 'محطات المطبخ',
        subtitle: activeBranch?.name ?? 'تصفية شاشة المطبخ وتوجيه الطابعات الحرارية',
        compact: true,
        stats: heroStats,
        actions: (
          <HeroActionChip
            label="محطة جديدة"
            icon="add"
            variant="primary"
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
        emptyMessage="أنشئ محطات تحضير (مثل المشويات، البيتزا، المشروبات) لتوزيع تذاكر شاشة المطبخ والطابعات الحرارية."
        emptyCtaLabel="محطة جديدة"
        onEmptyCta={() => navigation.navigate('KitchenStationForm', {})}
        keyExtractor={(row, idx) => String(row.id ?? idx)}
        renderItem={({ item, index }) => {
          const sla = item.sla_minutes != null ? `SLA ${numberText(item.sla_minutes)} د` : 'SLA 15 د';
          const printer = item.printer_name ? `طابعة: ${String(item.printer_name)}` : 'شاشة KDS فقط';
          const codeStr = asText(item.code, '');
          const secondary = [codeStr ? `\u2066${codeStr}\u2069` : '', sla, printer].filter(Boolean).join(' · ');
          const colorHex = typeof item.color === 'string' && item.color ? item.color : null;
          const rawNotes = item.notes ? String(item.notes).trim() : '';
          const localizedNotes =
            /^kds station only[;:]?\s*not a printer\.?$/i.test(rawNotes)
              ? 'مخصصة لعرض شاشة المطبخ KDS دون طباعة ورقية مباشرة'
              : rawNotes || undefined;
          return (
            <EntityRow
              primary={asText(item.name, 'محطة')}
              secondary={secondary || undefined}
              meta={localizedNotes}
              fallback={
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: radius.md,
                    backgroundColor: c.primarySoftMuted,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {colorHex ? (
                    <View
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: 8,
                        backgroundColor: colorHex,
                        borderWidth: 2,
                        borderColor: c.surface,
                      }}
                    />
                  ) : (
                    <AppIcon name="kitchen" size={18} color={c.accent} weight="duotone" />
                  )}
                </View>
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
