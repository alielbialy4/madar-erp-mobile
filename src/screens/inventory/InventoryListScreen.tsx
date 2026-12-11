import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { get } from '@/api/client';
import { inventoryAPI } from '@/api/inventory';
import { extractArray, extractPagination } from '@/utils/data';
import { InventoryHero } from '@/components/inventory/InventoryHero';
import { InventoryListCard } from '@/components/inventory/InventoryListCard';
import { InventoryListShell } from '@/components/inventory/InventoryListShell';
import { mapInventoryRow } from '@/components/inventory/inventoryRowUtils';
import { INVENTORY_LIST_PRESETS, getPresetSearchParam } from '@/components/inventory/inventoryListPresets';
import { spacing } from '@/constants/spacing';
import type { ApiEnvelope, ListParams } from '@/types/api';
import type { MoreStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'InventoryList'>;
type Route = RouteProp<MoreStackParamList, 'InventoryList'>;

export function InventoryListScreen({ navigation, route }: { navigation: Nav; route: Route }) {
  const presetKey = route.params.preset;
  const warehouseId = route.params.warehouse_id;
  const warehouseName = route.params.warehouse_name;
  const referenceType = route.params.reference_type;
  const referenceId = route.params.reference_id;
  const preset = INVENTORY_LIST_PRESETS[presetKey];
  const { width } = useWindowDimensions();
  const isTablet = width >= 900;

  const [listItems, setListItems] = useState<Record<string, unknown>[]>([]);
  const [outCount, setOutCount] = useState(0);
  const [refreshingHero, setRefreshingHero] = useState(false);
  const [shellKey, setShellKey] = useState(0);

  useEffect(() => {
    if (presetKey === 'warehouses') {
      navigation.replace('Warehouses');
    }
  }, [navigation, presetKey]);

  useEffect(() => {
    if (presetKey !== 'balances') return;
    let alive = true;
    inventoryAPI
      .products({ status: 'out', per_page: 1, ...(warehouseId ? { warehouse_id: warehouseId } : {}) })
      .then((res) => {
        if (!alive) return;
        setOutCount(extractPagination(res)?.total ?? extractArray(res).length);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [presetKey, shellKey, warehouseId]);

  const loader = useCallback(
    (params: ListParams) => get(preset.endpoint, params) as Promise<ApiEnvelope<Record<string, unknown>[]>>,
    [preset.endpoint],
  );

  const stats = useMemo(() => {
    if (presetKey === 'balances') {
      return [
        { label: 'سجل', value: listItems.length },
        { label: 'نفد', value: outCount, tone: 'danger' as const },
      ];
    }
    if (presetKey === 'expiry') {
      const expired = listItems.filter((r) => r.status === 'expired').length;
      return [
        { label: 'تنبيه', value: listItems.length },
        { label: 'منتهي', value: expired, tone: 'danger' as const },
      ];
    }
    return [{ label: 'العناصر', value: listItems.length }];
  }, [listItems, outCount, presetKey]);

  const canOpenItem = useCallback(
    (item: Record<string, unknown>) => {
      if (presetKey === 'balances' || presetKey === 'expiry') {
        const pid = Number(item.product_id ?? (item.product as Record<string, unknown> | undefined)?.id);
        return Number.isFinite(pid) && pid > 0;
      }
      return true;
    },
    [presetKey],
  );

  const openItem = useCallback(
    (item: Record<string, unknown>) => {
      if (presetKey === 'balances' || presetKey === 'expiry') {
        const pid = Number(item.product_id ?? (item.product as Record<string, unknown> | undefined)?.id);
        if (!Number.isFinite(pid) || pid <= 0) return;
        navigation.navigate('StockBalanceDetail', {
          product_id: pid,
          warehouse_id: String(item.warehouse_id ?? warehouseId ?? ''),
          product_name: String(item.product_name ?? (item.product as Record<string, unknown>)?.name ?? ''),
        });
        return;
      }
      if (presetKey === 'movements') {
        navigation.navigate('InventoryMovementDetail', { movement: item });
        return;
      }
      if (presetKey === 'stockCounts') {
        navigation.navigate('StockCountDetail', { id: String(item.id) });
        return;
      }
      if (presetKey === 'requisitions') {
        navigation.navigate('RequisitionDetail', { id: String(item.id) });
        return;
      }
      if (presetKey === 'reorderRules') {
        navigation.navigate('ReorderRuleForm', { id: Number(item.id) });
      }
    },
    [navigation, presetKey, warehouseId],
  );

  const hero = (
    <InventoryHero
      eyebrow={preset.eyebrow}
      title={warehouseName ? `${preset.title} — ${warehouseName}` : preset.title}
      subtitle={
        warehouseName ? `أرصدة مخزن «${warehouseName}» فقط.` : preset.subtitle
      }
      stats={stats}
      metaLabel={`${listItems.length} عنصر`}
      isLoading={refreshingHero}
      onRefresh={() => {
        setRefreshingHero(true);
        setShellKey((k) => k + 1);
        setTimeout(() => setRefreshingHero(false), 400);
      }}
      statsOnly={!isTablet}
      compact
      onBack={isTablet ? navigation.goBack : undefined}
    />
  );

  const renderCard = useCallback(
    (item: Record<string, unknown>) => {
      const mapped = mapInventoryRow(presetKey, item);
      const clickable = canOpenItem(item);
      return (
        <View style={{ paddingHorizontal: spacing.lg }}>
          <InventoryListCard {...mapped} onPress={clickable ? () => openItem(item) : undefined} />
        </View>
      );
    },
    [canOpenItem, presetKey, openItem],
  );

  const fixedParams = useMemo(() => {
    const next: Record<string, unknown> = {};
    if (warehouseId) next.warehouse_id = warehouseId;
    if (referenceType) next.reference_type = referenceType;
    if (referenceId) next.reference_id = referenceId;
    return Object.keys(next).length > 0 ? next : undefined;
  }, [referenceId, referenceType, warehouseId]);

  if (presetKey === 'warehouses') return null;

  return (
    <InventoryListShell
      key={`${presetKey}-${shellKey}`}
      title={preset.title}
      onBack={navigation.goBack}
      surface={preset.surface}
      loader={loader}
      searchParam={getPresetSearchParam(presetKey)}
      searchEnabled={preset.supportsSearch !== false}
      searchPlaceholder="بحث..."
      supportedFilters={preset.supportedFilters ?? []}
      defaultParams={preset.defaultParams}
      fixedParams={fixedParams}
      lockedWarehouseId={warehouseId}
      warehouseName={warehouseName}
      listHeader={hero}
      emptyTitle={preset.emptyTitle}
      emptyMessage={preset.emptyMessage}
      onItemsChange={setListItems}
      layout={width >= 768 ? 'table' : 'cards'}
      renderItem={renderCard}
      onItemPress={openItem}
    />
  );
}
