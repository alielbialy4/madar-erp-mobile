import React, { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { warehousesAPI } from '@/api/inventory';
import { AppScreen } from '@/components/layout';
import { AppButton, AppIcon } from '@/components/ui';
import { EntityRow, MadarSection, MadarSurface } from '@/components/madar';
import { InventoryHero } from '@/components/inventory/InventoryHero';
import { DetailInfoCard } from '@/components/products/DetailInfoCard';
import { AppEmptyState, AppErrorState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { useInventoryDirectoryAccess } from '@/hooks/useInventoryDirectoryAccess';
import { useColors } from '@/hooks/useColors';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { numberText } from '@/utils/format';
import { mapInventoryRow } from '@/components/inventory/inventoryRowUtils';
import type { Warehouse } from '@/types/api';
import type { MoreStackParamList } from '@/types/navigation';
import { spacing } from '@/constants/spacing';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'WarehouseDetail'>;
type Route = RouteProp<MoreStackParamList, 'WarehouseDetail'>;

export function WarehouseDetailScreen({ route, navigation }: { route: Route; navigation: Nav }) {
  const c = useColors();
  const toast = useToast();
  const { canManage } = useInventoryDirectoryAccess();
  const id = route.params.id;

  const [warehouse, setWarehouse] = useState<Warehouse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await warehousesAPI.get(id, { include_balances: true, balances_limit: 100 });
      setWarehouse(extractData<Warehouse>(res) ?? null);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const remove = async () => {
    setDeleting(true);
    try {
      await warehousesAPI.delete(id);
      toast.success('تم حذف المخزن');
      navigation.navigate('Warehouses');
    } catch (err) {
      setDeleteOpen(false);
      toast.error(normalizeApiError(err).message);
    } finally {
      setDeleting(false);
    }
  };

  if (loading && !warehouse) {
    return (
      <AppScreen title="تفاصيل المخزن" onBack={navigation.goBack}>
        <AppLoadingState />
      </AppScreen>
    );
  }

  if (error && !warehouse) {
    return (
      <AppScreen title="تفاصيل المخزن" onBack={navigation.goBack}>
        <AppErrorState message={error} onRetry={() => void load()} />
      </AppScreen>
    );
  }

  if (!warehouse) {
    return (
      <AppScreen title="تفاصيل المخزن" onBack={navigation.goBack}>
        <AppErrorState message="المخزن غير موجود" onRetry={navigation.goBack} />
      </AppScreen>
    );
  }

  const isActive = warehouse.status !== 'inactive';
  const balances = warehouse.balances ?? [];
  const rawCode = warehouse.code?.trim();

  return (
    <>
      <AppScreen title="تفاصيل المخزن" noHeader scroll onRefresh={() => void load()} refreshing={loading}>
        <View style={{ maxWidth: 1120, width: '100%', alignSelf: 'center', paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg }}>
          <InventoryHero
            eyebrow="المخزن"
            title={warehouse.name}
            subtitle={warehouse.location ? `${warehouse.location} • ${warehouse.branch?.name ?? 'غير مرتبط بفرع'}` : (warehouse.branch?.name ?? 'مخزن مستقل — بدون موقع محدد')}
            onBack={navigation.goBack}
            stats={[
              { label: 'أصناف بالمخزن', value: numberText(warehouse.products_count ?? balances.length) },
              { label: 'الحالة', value: isActive ? 'نشط' : 'غير نشط', tone: isActive ? 'success' : 'warning' },
            ]}
            chips={[
              {
                label: 'كل الأرصدة',
                icon: 'inventory-2',
                onPress: () =>
                  navigation.navigate('InventoryList', {
                    preset: 'balances',
                    warehouse_id: id,
                    warehouse_name: warehouse.name,
                  }),
              },
              ...(canManage
                ? [
                    {
                      label: 'تعديل المخزن',
                      icon: 'edit' as const,
                      onPress: () => navigation.navigate('WarehouseForm', { id }),
                      primary: true,
                    },
                    {
                      label: 'حذف',
                      icon: 'delete-outline' as const,
                      onPress: () => setDeleteOpen(true),
                      danger: true,
                    },
                  ]
                : []),
            ]}
            onRefresh={() => void load()}
            isLoading={loading}
          />

          <DetailInfoCard
            title="بيانات المخزن"
            icon="warehouse"
            columns={2}
            fields={[
              { label: 'اسم المخزن', value: warehouse.name, kind: 'text' },
              { label: 'الكود التعريفي', value: rawCode ? `\u2066${rawCode}\u2069` : '—', kind: 'text' },
              { label: 'الفرع المرتبط', value: warehouse.branch?.name ?? 'مخزن مستقل (غير مرتبط)', kind: 'text' },
              { label: 'الموقع التشغيلي', value: warehouse.location ?? '—', kind: 'text' },
            ]}
          />

          <MadarSection
            title={`أصناف بالمخزن (${balances.length})`}
            action={
              balances.length > 0 ? (
                <AppButton
                  title="عرض سجل الأرصدة"
                  variant="ghost"
                  size="sm"
                  onPress={() =>
                    navigation.navigate('InventoryList', {
                      preset: 'balances',
                      warehouse_id: id,
                      warehouse_name: warehouse.name,
                    })
                  }
                />
              ) : undefined
            }
          >
            <MadarSurface padded={false}>
              {balances.length === 0 ? (
                <View style={{ padding: spacing.lg }}>
                  <AppEmptyState
                    title="لا توجد أرصدة موجبة في هذا المخزن"
                    message="ستظهر المنتجات هنا فور استلام مشتريات أو تحويل مخزون أو تسوية رصيد."
                  />
                </View>
              ) : (
                balances.slice(0, 20).map((row, index, arr) => {
                  const model = mapInventoryRow('balances', row as Record<string, unknown>);
                  const pid = Number(row.product_id ?? (row.product as Record<string, unknown>)?.id);
                  return (
                    <View
                      key={String(row.id ?? index)}
                      style={{
                        borderBottomWidth: index < arr.length - 1 ? 1 : 0,
                        borderBottomColor: c.borderSubtle,
                        paddingHorizontal: spacing.sm,
                      }}
                    >
                      <EntityRow
                        primary={model.title}
                        secondary={model.subtitle}
                        badgeLabel={model.meta ? `\u2066${model.meta}\u2069` : `\u2066${numberText(row.quantity ?? 0)}\u2069`}
                        badgeTone="info"
                        fallback={<AppIcon name="inventory-2" size={18} color={c.accent} weight="duotone" />}
                        onPress={
                          Number.isFinite(pid) && pid > 0
                            ? () =>
                                navigation.navigate('StockBalanceDetail', {
                                  product_id: pid,
                                  warehouse_id: id,
                                  product_name: String(
                                    (row as Record<string, unknown>).product_name ??
                                      (row.product as Record<string, unknown>)?.name ??
                                      '',
                                  ),
                                })
                            : undefined
                        }
                      />
                    </View>
                  );
                })
              )}
            </MadarSurface>
          </MadarSection>
        </View>
      </AppScreen>

      <ConfirmDialog
        visible={deleteOpen}
        title="حذف المخزن"
        message={`هل أنت متأكد من حذف «${warehouse.name}»؟`}
        loading={deleting}
        onConfirm={() => void remove()}
        onCancel={() => setDeleteOpen(false)}
      />
    </>
  );
}
