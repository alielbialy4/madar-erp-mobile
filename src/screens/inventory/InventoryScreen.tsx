import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { inventoryAPI, warehousesAPI } from '@/api/inventory';
import { AppScreen, ModuleHeader } from '@/components/layout';
import { AppBadge, AppButton, AppIcon } from '@/components/ui';
import { EntityRow, MadarSection, MadarSurface } from '@/components/madar';
import { InventoryScopeBanner } from '@/components/inventory/InventoryScopeBanner';
import { mapInventoryRow } from '@/components/inventory/inventoryRowUtils';
import { WarehouseListCard } from '@/components/inventory/WarehouseListCard';
import { useInventoryScope } from '@/hooks/useInventoryScope';
import type { Warehouse } from '@/types/api';
import { AppEmptyState, AppErrorState, AppLoadingState } from '@/components/feedback';
import { extractArray, extractPagination } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { chevronForwardIcon } from '@/utils/rtl';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import { flexRow, textStart } from '@/constants/layout';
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
  const { width } = useWindowDimensions();
  const isWide = width >= 960;
  const gridCols = width >= 1120 ? 5 : width >= 720 ? 3 : 2;
  const cellBasis = gridCols === 5 ? '18.5%' : gridCols === 3 ? '31.5%' : '47.5%';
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
  const invCopy = useMemo(
    () =>
      lang === 'fr'
        ? {
            eyebrow: 'Stock',
            title: 'Centre d’exploitation des stocks',
            subtitle: 'Suivez les soldes, les péremptions et accédez aux opérations de stock.',
            warehouses: 'Entrepôts',
            balances: 'Soldes',
            out: 'Ruptures',
            expiry: 'Péremptions',
            adjust: 'Nouvel ajustement',
            transfer: 'Transfert',
            sections: 'Modules d’inventaire',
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
              subtitle: 'Monitor stock balances, expiry alerts, and jump directly to stock operations.',
              warehouses: 'Warehouses',
              balances: 'Balances',
              out: 'Out of stock',
              expiry: 'Expiry',
              adjust: 'New adjustment',
              transfer: 'Transfer',
              sections: 'Inventory Workspaces',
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
              subtitle: 'راقب الأرصدة وتنبيهات الصلاحية، وانتقل مباشرة إلى عمليات الجرد والتحويل والتسوية.',
              warehouses: 'المخازن',
              balances: 'أرصدة',
              out: 'نفد',
              expiry: 'صلاحية',
              adjust: 'تسوية جديدة',
              transfer: 'تحويل مخزون',
              sections: 'وحدات تشغيل المخزون',
              manageWarehouses: 'إدارة المخازن',
              recentBalances: 'أرصدة حديثة',
              expiryAlerts: 'تنبيهات الصلاحية',
              viewAll: 'عرض الكل',
              emptyWarehouses: 'لا توجد مخازن',
              emptyBalances: 'لا توجد أرصدة',
              emptyExpiry: 'لا توجد تنبيهات صلاحية حالياً',
            },
    [lang],
  );

  return (
    <AppScreen title={invCopy.eyebrow} noHeader scroll onRefresh={() => void load()} refreshing={loading}>
      <View style={{ maxWidth: 1280, width: '100%', alignSelf: 'center', gap: spacing.lg, paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl }}>
        <View style={{ gap: spacing.sm }}>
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
            actions={
              <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' }}>
                <AppButton
                  title={invCopy.adjust}
                  variant="primary"
                  size="sm"
                  onPress={() => navigation.navigate('StockAdjustment')}
                  leftIcon="add"
                />
                <AppButton
                  title={invCopy.transfer}
                  variant="secondary"
                  size="sm"
                  onPress={() => navigation.navigate('StockTransfer')}
                  leftIcon="swap-horiz"
                />
                <AppButton
                  title={invCopy.warehouses}
                  variant="secondary"
                  size="sm"
                  onPress={() => navigation.navigate('Warehouses')}
                  leftIcon="warehouse"
                />
              </View>
            }
          />
        </View>

        {loading && balances.length === 0 && warehouses.length === 0 ? <AppLoadingState variant="skeleton" skeletonRows={4} /> : null}
        {error ? <AppErrorState message={error} onRetry={() => void load()} /> : null}

        {!error ? (
          <>
            <MadarSection title={invCopy.sections}>
              <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
                {HUB_LINKS.map((link) => (
                  <Pressable
                    key={hubLinkKey(link)}
                    onPress={() => openHubLink(link)}
                    style={({ pressed }) => ({
                      flexGrow: 1,
                      flexBasis: cellBasis,
                      minWidth: 164,
                      borderRadius: radius.xl,
                      borderWidth: 1,
                      borderColor: c.borderSubtle,
                      backgroundColor: pressed ? c.softPrimary : c.surface,
                      paddingHorizontal: spacing.sm + 2,
                      paddingVertical: spacing.sm + 4,
                      ...flexRow,
                      alignItems: 'center',
                      gap: spacing.xs + 2,
                    })}
                  >
                    <View
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: radius.md,
                        backgroundColor: c.softPrimary,
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <AppIcon name={link.icon} size={17} color={c.accent} weight="duotone" />
                    </View>
                    <Text
                      translate={false}
                      numberOfLines={2}
                      style={{
                        ...textStart,
                        flex: 1,
                        fontFamily: fonts.bold,
                        fontSize: typography.small,
                        lineHeight: 18,
                        color: c.text,
                      }}
                    >
                      {lang === 'fr' ? link.label.fr : lang === 'en' ? link.label.en : link.label.ar}
                    </Text>
                    <AppIcon name={chevronForwardIcon()} size={13} color={c.textCaption} />
                  </Pressable>
                ))}
              </View>
            </MadarSection>

            <View style={isWide ? { ...flexRow, alignItems: 'flex-start', gap: spacing.lg } : { gap: spacing.lg }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <MadarSection
                  title={`${invCopy.warehouses} (${warehouses.length})`}
                  action={<AppButton title={invCopy.manageWarehouses} variant="ghost" size="sm" onPress={() => navigation.navigate('Warehouses')} />}
                >
                  <MadarSurface padded={false}>
                    {warehouses.length === 0 ? (
                      <View style={{ padding: spacing.lg }}>
                        <AppEmptyState title={invCopy.emptyWarehouses} />
                      </View>
                    ) : (
                      warehouses.slice(0, 5).map((row, index, arr) => (
                        <View
                          key={`wh-${index}`}
                          style={{
                            borderBottomWidth: index < arr.length - 1 ? StyleSheet.hairlineWidth : 0,
                            borderBottomColor: c.borderSubtle,
                            paddingHorizontal: spacing.xs,
                          }}
                        >
                          <WarehouseListCard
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
                        </View>
                      ))
                    )}
                  </MadarSurface>
                </MadarSection>
              </View>

              <View style={{ flex: 1, minWidth: 0 }}>
                <MadarSection
                  title={invCopy.expiryAlerts}
                  action={<AppButton title={invCopy.viewAll} variant="ghost" size="sm" onPress={() => goList('expiry')} />}
                >
                  <MadarSurface padded={false}>
                    {expiry.length === 0 ? (
                      <View style={{ padding: spacing.lg }}>
                        <AppEmptyState title={invCopy.emptyExpiry} />
                      </View>
                    ) : (
                      expiry.map((row, index) => {
                        const model = mapInventoryRow('expiry', row);
                        const pid = Number(row.product_id ?? (row.product as Record<string, unknown> | undefined)?.id);
                        return (
                          <View
                            key={`exp-${index}`}
                            style={{
                              borderBottomWidth: index < expiry.length - 1 ? StyleSheet.hairlineWidth : 0,
                              borderBottomColor: c.borderSubtle,
                              paddingHorizontal: spacing.sm,
                            }}
                          >
                            <EntityRow
                              primary={model.title}
                              secondary={model.subtitle}
                              meta={model.meta}
                              badgeLabel={model.badgeLabel}
                              badgeTone={model.badgeTone}
                              fallback={<AppIcon name="event-busy" size={18} color={c.warning} weight="duotone" />}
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
                          </View>
                        );
                      })
                    )}
                  </MadarSurface>
                </MadarSection>
              </View>
            </View>

            <MadarSection
              title={invCopy.recentBalances}
              action={<AppButton title={invCopy.viewAll} variant="ghost" size="sm" onPress={() => goList('balances')} />}
            >
              <MadarSurface padded={false}>
                {balances.length === 0 ? (
                  <View style={{ padding: spacing.lg }}>
                    <AppEmptyState title={invCopy.emptyBalances} />
                  </View>
                ) : (
                  balances.map((row, index) => {
                    const model = mapInventoryRow('balances', row);
                    const pid = Number(row.product_id ?? (row.product as Record<string, unknown> | undefined)?.id);
                    return (
                      <View
                        key={`bal-${index}`}
                        style={{
                          borderBottomWidth: index < balances.length - 1 ? StyleSheet.hairlineWidth : 0,
                          borderBottomColor: c.borderSubtle,
                          paddingHorizontal: spacing.sm,
                        }}
                      >
                        <EntityRow
                          primary={model.title}
                          secondary={model.subtitle}
                          meta={model.meta ? `\u2066${model.meta}\u2069` : undefined}
                          badgeLabel={model.badgeLabel}
                          badgeTone={model.badgeTone ?? 'success'}
                          fallback={<AppIcon name="inventory-2" size={18} color={c.accent} weight="duotone" />}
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
                      </View>
                    );
                  })
                )}
              </MadarSurface>
            </MadarSection>
          </>
        ) : null}
      </View>
    </AppScreen>
  );
}
