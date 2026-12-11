import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { inventoryAPI, warehousesAPI } from '@/api/inventory';
import { AppScreen, ModuleHeader } from '@/components/layout';
import { AppIcon } from '@/components/ui';
import { HeroActionChip } from '@/components/layout/HeroActionChip';
import { InventoryListCard } from '@/components/inventory/InventoryListCard';
import { InventoryScopeBanner } from '@/components/inventory/InventoryScopeBanner';
import { mapInventoryRow } from '@/components/inventory/inventoryRowUtils';
import { WarehouseListCard } from '@/components/inventory/WarehouseListCard';
import { createInventoryUiStyles } from '@/components/inventory/inventoryUiStyles';
import { useInventoryScope } from '@/hooks/useInventoryScope';
import type { Warehouse } from '@/types/api';
import { createCategoryStyles } from '@/components/categories/categoryStyles';
import { AppEmptyState, AppErrorState, AppLoadingState } from '@/components/feedback';
import { extractArray, extractPagination } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import { flexRow } from '@/constants/layout';
import type { InventoryListPresetKey, MoreStackParamList } from '@/types/navigation';
import { Text } from '@/components/ui/AppText';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'Inventory'>;

type HubScreen =
  | 'ReorderRulesList'
  | 'RequisitionsList'
  | 'StockCountsList'
  | 'StockAdjustmentsList'
  | 'StockTransfersList'
  | 'InventoryProducts'
  | 'ProductionOrders';

type HubLink =
  | { preset: InventoryListPresetKey; label: { ar: string; en: string; fr: string }; icon: string }
  | { screen: HubScreen; label: { ar: string; en: string; fr: string }; icon: string };

const HUB_LINKS: HubLink[] = [
  { screen: 'InventoryProducts', label: { ar: 'منتجات المخزون', en: 'Stock products', fr: 'Produits en stock' }, icon: 'category' },
  { preset: 'balances', label: { ar: 'أرصدة المخزون', en: 'Stock balances', fr: 'Soldes de stock' }, icon: 'inventory-2' },
  { preset: 'movements', label: { ar: 'حركات المخزون', en: 'Stock movements', fr: 'Mouvements de stock' }, icon: 'sync-alt' },
  { preset: 'expiry', label: { ar: 'تنبيهات الصلاحية', en: 'Expiry alerts', fr: 'Alertes de péremption' }, icon: 'event-busy' },
  { screen: 'ReorderRulesList', label: { ar: 'قواعد إعادة الطلب', en: 'Reorder rules', fr: 'Règles de réapprovisionnement' }, icon: 'rule' },
  { screen: 'RequisitionsList', label: { ar: 'طلبات الشراء الداخلية', en: 'Purchase requisitions', fr: 'Demandes d’achat' }, icon: 'assignment' },
  { screen: 'StockCountsList', label: { ar: 'جرد المخزون', en: 'Stock counts', fr: 'Inventaires physiques' }, icon: 'fact-check' },
  { screen: 'StockAdjustmentsList', label: { ar: 'سجل التسويات', en: 'Stock adjustments', fr: 'Ajustements de stock' }, icon: 'edit' },
  { screen: 'StockTransfersList', label: { ar: 'سجل التحويلات', en: 'Stock transfers', fr: 'Transferts de stock' }, icon: 'swap-horiz' },
  { screen: 'ProductionOrders', label: { ar: 'أوامر التصنيع', en: 'Production orders', fr: 'Ordres de fabrication' }, icon: 'precision-manufacturing' },
];

export function InventoryScreen({ navigation }: { navigation: Nav }) {
  const c = useColors();
  const cs = useMemo(() => createCategoryStyles(c), [c]);
  const ui = useMemo(() => createInventoryUiStyles(c), [c]);
  const { canManageDirectory } = useInventoryScope();
  const [balances, setBalances] = useState<Record<string, unknown>[]>([]);
  const [expiry, setExpiry] = useState<Record<string, unknown>[]>([]);
  const [warehouses, setWarehouses] = useState<Record<string, unknown>[]>([]);
  const [outCount, setOutCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [balancesRes, expiryRes, warehousesRes, outRes] = await Promise.all([
        inventoryAPI.balances({ per_page: 8 }),
        inventoryAPI.expiryStock({ per_page: 6, near_expiry_only: 1 }),
        warehousesAPI.list({ per_page: 50 }),
        inventoryAPI.products({ status: 'out', per_page: 1 }).catch(() => null),
      ]);
      setBalances(extractArray(balancesRes));
      setExpiry(extractArray(expiryRes));
      setWarehouses(extractArray(warehousesRes));
      if (outRes) {
        setOutCount(extractPagination(outRes)?.total ?? extractArray(outRes).length);
      }
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const goList = (preset: InventoryListPresetKey) => navigation.navigate('InventoryList', { preset });

  const openHubLink = (link: HubLink) => {
    if ('screen' in link) {
      navigation.navigate(link.screen);
      return;
    }
    goList(link.preset);
  };

  const hubLinkKey = (link: HubLink) => ('screen' in link ? link.screen : link.preset);
  const { i18n } = useTranslation();
  const lang = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').slice(0, 2);
  const invCopy =
    lang === 'fr'
      ? {
          eyebrow: 'Stock',
          title: 'Centre d’exploitation des stocks',
          subtitle: 'Suivez les soldes, les péremptions et accédez aux mouvements de stock.',
          warehouses: 'Entrepôts',
          balances: 'Soldes',
          out: 'Ruptures',
          expiry: 'Péremptions',
          adjust: 'Ajustement',
          transfer: 'Transfert',
          sections: 'Modules',
          manageWarehouses: 'Gérer les entrepôts',
          recentBalances: 'Soldes récents',
          expiryAlerts: 'Alertes de péremption',
          viewAll: 'Tout afficher',
          emptyWarehouses: 'Aucun entrepôt',
          emptyBalances: 'Aucun solde',
          emptyExpiry: 'Aucune alerte de péremption',
        }
      : lang === 'en'
        ? {
            eyebrow: 'Inventory',
            title: 'Inventory Operations Hub',
            subtitle: 'Monitor stock balances, expiry alerts, and jump directly to stock movements.',
            warehouses: 'Warehouses',
            balances: 'Balances',
            out: 'Out of stock',
            expiry: 'Expiry',
            adjust: 'Adjustment',
            transfer: 'Transfer',
            sections: 'Modules',
            manageWarehouses: 'Manage warehouses',
            recentBalances: 'Recent balances',
            expiryAlerts: 'Expiry alerts',
            viewAll: 'View all',
            emptyWarehouses: 'No warehouses',
            emptyBalances: 'No balances',
            emptyExpiry: 'No expiry alerts',
          }
        : {
            eyebrow: 'المخزون',
            title: 'مركز تشغيل المخزون',
            subtitle: 'راقب الرصيد والصلاحية، ثم انتقل مباشرة إلى حركة المخزون المطلوبة.',
            warehouses: 'مخازن',
            balances: 'أرصدة',
            out: 'نفد',
            expiry: 'صلاحية',
            adjust: 'تسوية',
            transfer: 'تحويل',
            sections: 'الأقسام',
            manageWarehouses: 'إدارة المخازن',
            recentBalances: 'أرصدة حديثة',
            expiryAlerts: 'تنبيهات الصلاحية',
            viewAll: 'عرض الكل',
            emptyWarehouses: 'لا توجد مخازن',
            emptyBalances: 'لا توجد أرصدة',
            emptyExpiry: 'لا توجد تنبيهات صلاحية',
          };

  return (
    <AppScreen title={invCopy.eyebrow} noHeader scroll onRefresh={() => void load()} refreshing={loading}>
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <View style={{ paddingHorizontal: spacing.lg, gap: spacing.sm }}>
          <InventoryScopeBanner />
          <ModuleHeader
            eyebrow={invCopy.eyebrow}
            title={invCopy.title}
            subtitle={invCopy.subtitle}
            onBack={navigation.canGoBack?.() ? navigation.goBack : undefined}
            stats={[
              { label: invCopy.warehouses, value: warehouses.length },
              { label: invCopy.balances, value: balances.length },
              { label: invCopy.out, value: outCount, tone: 'danger' },
              { label: invCopy.expiry, value: expiry.length, tone: 'warning' },
            ]}
            onRefresh={() => void load()}
            refreshing={loading}
            compact
            actions={(
              <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
                <HeroActionChip label={invCopy.warehouses} icon="warehouse" onPress={() => navigation.navigate('Warehouses')} />
                <HeroActionChip label={invCopy.adjust} icon="edit" variant="primary" onPress={() => navigation.navigate('StockAdjustment')} />
                <HeroActionChip label={invCopy.transfer} icon="swap-horiz" onPress={() => navigation.navigate('StockTransfer')} />
              </View>
            )}
          />
        </View>

        {loading && balances.length === 0 && warehouses.length === 0 ? <AppLoadingState variant="skeleton" skeletonRows={4} /> : null}
        {error ? <AppErrorState message={error} onRetry={() => void load()} /> : null}

        {!error ? (
          <>
            <View style={{ paddingHorizontal: spacing.lg, gap: spacing.sm }}>
              <Text style={cs.sectionLabel}>{invCopy.sections}</Text>
              <View style={ui.chipsWrap}>
                {HUB_LINKS.map((link) => (
                  <Pressable
                    key={hubLinkKey(link)}
                    onPress={() => openHubLink(link)}
                    style={[cs.filterPill, ui.filterPillWithIcon]}
                  >
                    <AppIcon name={link.icon} size={16} color={c.accent} />
                    <Text translate={false} style={[cs.filterText, { color: c.text }]}>
                      {lang === 'fr' ? link.label.fr : lang === 'en' ? link.label.en : link.label.ar}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
              <View style={ui.sectionHeaderRow}>
                <Text style={cs.sectionLabel}>{invCopy.warehouses}</Text>
                <Pressable onPress={() => navigation.navigate('Warehouses')}>
                  <Text style={ui.linkAction}>{invCopy.manageWarehouses}</Text>
                </Pressable>
              </View>
              {warehouses.length === 0 ? (
                <AppEmptyState title={invCopy.emptyWarehouses} />
              ) : (
                warehouses.slice(0, 4).map((row, index) => (
                  <WarehouseListCard
                    key={`wh-${index}`}
                    warehouse={row as Warehouse}
                    canManage={canManageDirectory}
                    variant="compact"
                    onPress={() => navigation.navigate('WarehouseDetail', { id: String(row.id), name: String(row.name) })}
                    onEdit={
                      canManageDirectory
                        ? () => navigation.navigate('WarehouseForm', { id: String(row.id) })
                        : undefined
                    }
                  />
                ))
              )}
            </View>

            <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
              <View style={ui.sectionHeaderRow}>
                <Text style={cs.sectionLabel}>{invCopy.recentBalances}</Text>
                <Pressable onPress={() => goList('balances')}>
                  <Text style={ui.linkAction}>{invCopy.viewAll}</Text>
                </Pressable>
              </View>
              {balances.length === 0 ? (
                <AppEmptyState title={invCopy.emptyBalances} />
              ) : (
                balances.map((row, index) => {
                  const model = mapInventoryRow('balances', row);
                  const pid = Number(row.product_id ?? (row.product as Record<string, unknown> | undefined)?.id);
                  return (
                    <InventoryListCard
                      key={`bal-${index}`}
                      {...model}
                      icon="inventory-2"
                      variant="compact"
                      onPress={
                        Number.isFinite(pid) && pid > 0
                          ? () =>
                              navigation.navigate('StockBalanceDetail', {
                                product_id: pid,
                                warehouse_id: String(row.warehouse_id ?? ''),
                                product_name: String(row.product_name ?? (row.product as Record<string, unknown>)?.name ?? ''),
                              })
                          : undefined
                      }
                    />
                  );
                })
              )}
            </View>

            <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
              <View style={ui.sectionHeaderRow}>
                <Text translate={false} style={cs.sectionLabel}>{invCopy.expiryAlerts}</Text>
                <Pressable onPress={() => goList('expiry')}>
                  <Text translate={false} style={ui.linkAction}>{invCopy.viewAll}</Text>
                </Pressable>
              </View>
              {expiry.length === 0 ? (
                <AppEmptyState title={invCopy.emptyExpiry} />
              ) : (
                expiry.map((row, index) => {
                  const model = mapInventoryRow('expiry', row);
                  const pid = Number(row.product_id ?? (row.product as Record<string, unknown> | undefined)?.id);
                  return (
                    <InventoryListCard
                      key={`exp-${index}`}
                      {...model}
                      icon="event-busy"
                      variant="compact"
                      onPress={() => {
                        if (Number.isFinite(pid) && pid > 0) {
                          navigation.navigate('StockBalanceDetail', {
                            product_id: pid,
                            warehouse_id: String(row.warehouse_id ?? ''),
                            product_name: String(row.product_name ?? (row.product as Record<string, unknown>)?.name ?? ''),
                          });
                        } else {
                          goList('expiry');
                        }
                      }}
                    />
                  );
                })
              )}
            </View>
          </>
        ) : null}
      </View>
    </AppScreen>
  );
}
