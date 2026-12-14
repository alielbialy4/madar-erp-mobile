import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { EclipsePosIcon } from '@/components/navigation/eclipse/EclipsePosIcon';
import { HEADER_CHROME } from '@/constants/headerChrome';
import { isRtl, sidebarAreaRtl } from '@/constants/layout';
import {
  NAVIGATION_RAIL_WIDTH,
  SIDEBAR_BORDER,
  SIDEBAR_FOOTER_BTN_BG,
  SIDEBAR_ITEM_PRESSED_BG,
} from '@/constants/sidebarLayout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useThemeStore } from '@/store/themeStore';
import { hasFeature, hasPermission } from '@/utils/permissions';
import { haptics } from '@/utils/haptics';
import type { SidebarNavAction } from '@/navigation/sidebarNavMap';
import type { MainTabParamList } from '@/types/navigation';

type RailDestination = {
  id: string;
  ar: string;
  en: string;
  fr: string;
  icon: string;
  action: SidebarNavAction;
  matches: (activeTab: keyof MainTabParamList, activeRoute?: string) => boolean;
};

type Props = {
  activeTab: keyof MainTabParamList;
  activeRoute?: string;
  canAccessPosTab: boolean;
  canAccessProductsTab: boolean;
  canAccessSalesTab: boolean;
  canExpandInline: boolean;
  onExpandOrOpenDrawer: () => void;
  onNavigate: (action: SidebarNavAction) => void;
  onOpenCommandPalette?: () => void;
};

/**
 * MADAR SIGNATURE 76px Adaptive Deep Navy Navigation Rail.
 * Serves medium tablets (768-1079px) and collapsed large tablets/desktops (>= 1080px).
 */
export function TabletNavigationRail({
  activeTab,
  activeRoute,
  canAccessPosTab,
  canAccessProductsTab,
  canAccessSalesTab,
  canExpandInline,
  onExpandOrOpenDrawer,
  onNavigate,
  onOpenCommandPalette,
}: Props) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { t, i18n } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const viewMode = useBranchStore((s) => s.viewMode);
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const isSuperAdmin = Boolean(user?.is_super_admin);

  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const langKey: 'ar' | 'en' | 'fr' = lang.startsWith('fr') ? 'fr' : lang.startsWith('en') ? 'en' : 'ar';

  const canReports = useMemo(
    () => Boolean(isSuperAdmin || hasPermission(user, ['view_reports', 'view_financial_reports'])),
    [isSuperAdmin, user],
  );
  const canInventory = useMemo(
    () => Boolean(isSuperAdmin || (hasFeature(user, 'inventory') && hasPermission(user, ['manage_inventory', 'view_inventory']))),
    [isSuperAdmin, user],
  );
  const canFinance = useMemo(
    () => Boolean(isSuperAdmin || hasPermission(user, ['manage_financial_accounts', 'manage_vaults', 'manage_expenses'])),
    [isSuperAdmin, user],
  );

  const destinations = useMemo<RailDestination[]>(() => {
    const items: RailDestination[] = [
      {
        id: 'rail-home',
        ar: 'الرئيسية',
        en: 'Home',
        fr: 'Accueil',
        icon: 'home',
        action: { kind: 'tab', tab: 'DashboardTab' },
        matches: (tab) => tab === 'DashboardTab',
      },
    ];

    if (canAccessPosTab && viewMode === 'branch') {
      items.push({
        id: 'rail-pos',
        ar: 'الكاشير',
        en: 'POS',
        fr: 'Caisse',
        icon: 'point-of-sale',
        action: { kind: 'tab', tab: 'POSTab' },
        matches: (tab) => tab === 'POSTab',
      });
    }

    if (canAccessSalesTab && viewMode === 'branch') {
      items.push({
        id: 'rail-sales',
        ar: 'المبيعات',
        en: 'Sales',
        fr: 'Ventes',
        icon: 'receipt-long',
        action: { kind: 'tab', tab: 'SalesTab' },
        matches: (tab) => tab === 'SalesTab',
      });
    }

    if (canAccessProductsTab) {
      items.push({
        id: 'rail-products',
        ar: 'المنتجات',
        en: 'Catalog',
        fr: 'Produits',
        icon: 'inventory-2',
        action: { kind: 'products', screen: 'ProductsHome' },
        matches: (tab) => tab === 'ProductsTab',
      });
    }

    if (canInventory) {
      items.push({
        id: 'rail-inventory',
        ar: 'المخزون',
        en: 'Stock',
        fr: 'Stock',
        icon: 'warehouse',
        action: { kind: 'more', screen: 'Inventory' },
        matches: (tab, route) =>
          tab === 'MoreTab' &&
          Boolean(route && (route.includes('Inventory') || route.includes('Stock') || route.includes('Warehouse'))),
      });
    }

    if (canFinance) {
      items.push({
        id: 'rail-finance',
        ar: 'المالية',
        en: 'Finance',
        fr: 'Finance',
        icon: 'account-balance',
        action: { kind: 'more', screen: 'FinancialAccounts' },
        matches: (tab, route) =>
          tab === 'MoreTab' &&
          Boolean(route && (route.includes('Financial') || route.includes('Vault') || route.includes('Expense'))),
      });
    }

    if (canReports) {
      items.push({
        id: 'rail-reports',
        ar: 'التقارير',
        en: 'Reports',
        fr: 'Rapports',
        icon: 'assessment',
        action: { kind: 'more', screen: 'Reports' },
        matches: (tab, route) => tab === 'MoreTab' && Boolean(route && route.includes('Report')),
      });
    }

    items.push({
      id: 'rail-more',
      ar: 'العمليات',
      en: 'Modules',
      fr: 'Modules',
      icon: 'apps',
      action: { kind: 'more', screen: 'MoreHome' },
      matches: (tab, route) => tab === 'MoreTab' && (!route || route === 'MoreTab' || route.includes('MoreHome')),
    });

    return items;
  }, [
    canAccessPosTab,
    canAccessProductsTab,
    canAccessSalesTab,
    canFinance,
    canInventory,
    canReports,
    viewMode,
  ]);

  const expandLabel =
    langKey === 'fr'
      ? canExpandInline
        ? 'Développer la barre latérale'
        : 'Tous les modules'
      : langKey === 'en'
        ? canExpandInline
          ? 'Expand sidebar'
          : 'All modules'
        : canExpandInline
          ? 'توسيع القائمة الجانبية'
          : 'كل الوحدات';

  return (
    <View
      style={[
        styles.rail,
        sidebarAreaRtl,
        {
          width: NAVIGATION_RAIL_WIDTH,
          backgroundColor: c.sidebar,
          paddingTop: insets.top,
          paddingBottom: Math.max(insets.bottom, spacing.sm),
          ...(isRtl
            ? { borderLeftWidth: 1, borderLeftColor: SIDEBAR_BORDER }
            : { borderRightWidth: 1, borderRightColor: SIDEBAR_BORDER }),
        },
      ]}
    >
      {/* Top Brand + Expand Trigger */}
      <View style={[styles.topBar, { borderBottomColor: SIDEBAR_BORDER }]}>
        <Pressable
          onPress={() => {
            haptics.selection();
            onExpandOrOpenDrawer();
          }}
          accessibilityRole="button"
          accessibilityLabel={expandLabel}
          style={({ pressed }) => [
            styles.brandBtn,
            {
              backgroundColor: pressed ? SIDEBAR_ITEM_PRESSED_BG : SIDEBAR_FOOTER_BTN_BG,
              borderColor: SIDEBAR_BORDER,
            },
          ]}
        >
          <BrandLogo height={24} inverted />
        </Pressable>
      </View>

      {/* Quick Actions: Expand Menu & Quick Search */}
      <View style={styles.quickCluster}>
        <Pressable
          onPress={() => {
            haptics.selection();
            onExpandOrOpenDrawer();
          }}
          accessibilityRole="button"
          accessibilityLabel={expandLabel}
          style={({ pressed }) => [
            styles.utilityBtn,
            {
              backgroundColor: pressed ? SIDEBAR_ITEM_PRESSED_BG : SIDEBAR_FOOTER_BTN_BG,
              borderColor: SIDEBAR_BORDER,
            },
          ]}
        >
          <AppIcon name="sidebar" size={18} color={c.sidebarForeground} />
        </Pressable>

        {onOpenCommandPalette ? (
          <Pressable
            onPress={() => {
              haptics.selection();
              onOpenCommandPalette();
            }}
            accessibilityRole="button"
            accessibilityLabel={t('header.search')}
            style={({ pressed }) => [
              styles.utilityBtn,
              {
                backgroundColor: pressed ? SIDEBAR_ITEM_PRESSED_BG : SIDEBAR_FOOTER_BTN_BG,
                borderColor: SIDEBAR_BORDER,
              },
            ]}
          >
            <AppIcon name="search" size={18} color={c.iceBlue} />
          </Pressable>
        ) : null}
      </View>

      {/* Core Destinations */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {destinations.map((dest) => {
          const active = dest.matches(activeTab, activeRoute);
          const isPos = dest.id === 'rail-pos';
          const label = dest[langKey];
          return (
            <Pressable
              key={dest.id}
              onPress={() => {
                if (isPos) haptics.confirm();
                else haptics.selection();
                onNavigate(dest.action);
              }}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [
                styles.destBtn,
                pressed && !active && { backgroundColor: SIDEBAR_ITEM_PRESSED_BG },
              ]}
            >
              {/* Coordinated Eclipse Edge Indicator on content-facing rail border */}
              {active ? (
                <View
                  pointerEvents="none"
                  style={[
                    styles.railEdgeIndicator,
                    {
                      backgroundColor: c.eclipseEdgeIndicatorCore,
                      borderColor: c.eclipseEdgeIndicator,
                    },
                  ]}
                />
              ) : null}

              {isPos ? (
                <View
                  style={[
                    styles.posMedallionOuter,
                    {
                      backgroundColor: c.eclipseOuterHousing,
                      borderColor: active ? c.eclipseOrbitalHighlight : c.eclipseMetalDark,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.posMedallionCore,
                      {
                        backgroundColor: active ? c.eclipseCoreBg : c.eclipseCoreUnselectedBg,
                        borderColor: active ? c.eclipseCoreRim : c.eclipseMetalDark,
                      },
                    ]}
                  >
                    <EclipsePosIcon
                      size={20}
                      color={c.primaryForeground}
                      accentColor={c.eclipseMetalLight}
                      focused={active}
                    />
                  </View>
                </View>
              ) : (
                <View
                  style={[
                    styles.destPlate,
                    active && {
                      backgroundColor: c.eclipseActivePlateBg,
                      borderColor: c.eclipseActivePlateBorder,
                      borderWidth: 1,
                    },
                  ]}
                >
                  <AppIcon
                    name={dest.icon}
                    size={20}
                    color={active ? c.dockFgActive : c.dockFgInactive}
                    weight={active ? 'fill' : 'regular'}
                  />
                </View>
              )}

              <AppText
                style={[
                  styles.destLabel,
                  {
                    color: active ? c.dockFgActive : c.dockFgInactive,
                    fontFamily: active ? fonts.bold : fonts.medium,
                  },
                ]}
                numberOfLines={1}
              >
                {label}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Bottom Settings & Theme */}
      <View style={[styles.bottomCluster, { borderTopColor: SIDEBAR_BORDER }]}>
        <Pressable
          onPress={toggleTheme}
          accessibilityRole="button"
          accessibilityLabel={t('header.theme')}
          style={({ pressed }) => [
            styles.utilityBtn,
            {
              backgroundColor: pressed ? SIDEBAR_ITEM_PRESSED_BG : SIDEBAR_FOOTER_BTN_BG,
              borderColor: SIDEBAR_BORDER,
            },
          ]}
        >
          <AppIcon
            name={theme === 'dark' ? 'light-mode' : 'dark-mode'}
            size={17}
            color={c.sidebarForeground}
          />
        </Pressable>
        <Pressable
          onPress={() => {
            haptics.selection();
            onNavigate({ kind: 'more', screen: 'Settings' });
          }}
          accessibilityRole="button"
          accessibilityLabel={t('header.settings')}
          style={({ pressed }) => [
            styles.utilityBtn,
            {
              backgroundColor: pressed ? SIDEBAR_ITEM_PRESSED_BG : SIDEBAR_FOOTER_BTN_BG,
              borderColor: SIDEBAR_BORDER,
            },
          ]}
        >
          <AppIcon name="settings" size={17} color={c.sidebarForeground} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rail: {
    alignItems: 'center',
  },
  topBar: {
    width: '100%',
    minHeight: HEADER_CHROME.rowHeight,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
  },
  brandBtn: {
    width: 42,
    height: 40,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  quickCluster: {
    width: '100%',
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingTop: spacing.sm + 2,
    paddingBottom: spacing.xs,
  },
  utilityBtn: {
    width: 42,
    height: 36,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
    width: '100%',
  },
  scrollContent: {
    alignItems: 'center',
    paddingVertical: spacing.xs + 2,
    gap: spacing.xs + 2,
  },
  destBtn: {
    width: 66,
    paddingVertical: 6,
    paddingHorizontal: 2,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    position: 'relative',
  },
  railEdgeIndicator: {
    position: 'absolute',
    end: -4,
    top: 10,
    width: 3,
    height: 24,
    borderRadius: radius.pill,
    borderWidth: 0.5,
  },
  destPlate: {
    width: 44,
    height: 32,
    borderRadius: radius.md + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  posMedallionOuter: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  posMedallionCore: {
    width: '100%',
    height: '100%',
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  destLabel: {
    fontSize: 10.5,
    lineHeight: 13,
    textAlign: 'center',
  },
  bottomCluster: {
    width: '100%',
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingTop: spacing.sm + 2,
    borderTopWidth: 1,
  },
});
