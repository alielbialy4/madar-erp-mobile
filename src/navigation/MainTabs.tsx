import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DashboardScreen } from '@/screens/dashboard/DashboardScreen';
import { POSStack } from './POSStack';
import { ProductsStack } from './ProductsStack';
import { SalesStack } from './SalesStack';
import { MoreStack } from './MoreStack';
import { Sidebar } from '@/components/layout/Sidebar';
import { PersistentTabletSidebar } from '@/components/layout/PersistentTabletSidebar';
import { Navbar } from '@/components/layout/Navbar';
import { ImmersiveExitChip } from '@/components/layout/header';
import { PremiumBottomNav } from '@/components/navigation/PremiumBottomNav';
import { TabletNavigationRail } from '@/components/navigation/TabletNavigationRail';
import { CommandPalette } from '@/components/navigation/CommandPalette';
import { navigateSidebarAction } from './sidebarNavigation';
import { sidebarActionKey } from './sidebarNavMap';
import type { SidebarNavAction } from './sidebarNavMap';
import { buildMobileSidebarMenu } from './buildSidebarMenu';
import { findCatalogEntry, flattenNavCatalog } from './navCatalog';
import { NavShellProvider } from './NavShellContext';
import { isPosFullscreen } from './posFullscreen';
import { contentAreaRtl, flexRow, isRtl, tabletShellRow } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useImmersiveStore } from '@/store/immersiveStore';
import { useLocaleStore } from '@/store/localeStore';
import { hasFeature, hasPermission } from '@/utils/permissions';
import type { MainTabParamList } from '@/types/navigation';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NavCatalogEntry } from './navCatalog';
import { popTabStackToRoot } from './nestedTabNavigation';
import { registerScopeResetListener } from './navigationRef';

const Tab = createBottomTabNavigator<MainTabParamList>();

export function MainTabs() {
  const c = useColors();
  const { width } = useWindowDimensions();
  /**
   * MADAR SIGNATURE 3-Tier Adaptive Navigation:
   * - Compact (< 768): Floating Deep Navy Bottom Dock + slide-over drawer
   * - Medium (768..1079) or Collapsed Large (>= 1080): 76px Deep Navy Navigation Rail
   * - Expanded (>= 1080): 256px Persistent Deep Navy Sidebar
   */
  const usesSideNav = width >= 768;
  const canExpandSidebarInline = width >= 1080;

  const user = useAuthStore((s) => s.user);
  const viewMode = useBranchStore((s) => s.viewMode);
  const language = useLocaleStore((s) => s.language);
  const isSuperAdmin = Boolean(user?.is_super_admin);
  const canAccessProductsTab = useMemo(
    () =>
      Boolean(
        isSuperAdmin ||
          hasPermission(user, [
            'manage_products',
            'manage_categories',
          ]),
      ),
    [isSuperAdmin, user],
  );
  const canAccessPosTab = useMemo(
    () =>
      Boolean(
        isSuperAdmin ||
          (hasFeature(user, 'pos') &&
            hasPermission(user, ['process_sales', 'manage_dining'])),
      ),
    [isSuperAdmin, user],
  );
  const canAccessSalesTab = useMemo(
    () =>
      Boolean(
        isSuperAdmin ||
          (hasFeature(user, 'pos') &&
            hasPermission(user, ['process_sales', 'void_receipt', 'manage_layaway'])),
      ),
    [isSuperAdmin, user],
  );

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [tabletSidebarCollapsed, setTabletSidebarCollapsed] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [activeSidebarRoute, setActiveSidebarRoute] = useState<string>('DashboardTab');
  const [activeTab, setActiveTab] = useState<keyof MainTabParamList>('DashboardTab');
  const tabNavigationRef = useRef<BottomTabNavigationProp<MainTabParamList> | null>(null);

  const posFullscreen = isPosFullscreen(activeTab);
  const immersive = useImmersiveStore((s) => s.enabled);
  const hideNavbar = posFullscreen || immersive;
  const showPersistentSidebar =
    canExpandSidebarInline && !posFullscreen && !immersive && !tabletSidebarCollapsed;
  const showNavigationRail =
    usesSideNav && !posFullscreen && !immersive && (!canExpandSidebarInline || tabletSidebarCollapsed);
  const hasPersistentSideChrome = showPersistentSidebar || showNavigationRail;

  useEffect(() => {
    return registerScopeResetListener(() => {
      setActiveSidebarRoute('DashboardTab');
      setActiveTab('DashboardTab');
    });
  }, []);

  useEffect(() => {
    if (!canExpandSidebarInline) setTabletSidebarCollapsed(false);
  }, [canExpandSidebarInline]);

  useEffect(() => {
    if (showPersistentSidebar) setSidebarOpen(false);
  }, [showPersistentSidebar]);

  const menu = useMemo(
    () => buildMobileSidebarMenu(isSuperAdmin, (perm) => hasPermission(user, perm), viewMode, (feature) => hasFeature(user, feature), language),
    [isSuperAdmin, user, viewMode, language],
  );

  const catalog = useMemo(() => flattenNavCatalog(menu), [menu]);

  const resolveSidebarRouteFromNavState = React.useCallback(
    (navState: { index?: number; routes?: { name: string; params?: Record<string, unknown>; state?: unknown }[] } | undefined): string | null => {
      if (!navState?.routes?.length) return null;
      const idx = typeof navState.index === 'number' ? navState.index : 0;
      const tabRoute = navState.routes[idx];
      if (!tabRoute) return null;
      const nestedState = tabRoute.state as { index?: number; routes?: { name: string; params?: Record<string, unknown> }[] } | undefined;
      const nestedRoute = nestedState?.routes?.[typeof nestedState.index === 'number' ? nestedState.index : 0];
      if (tabRoute.name === 'DashboardTab') return 'DashboardTab';
      if (tabRoute.name === 'POSTab') return 'POSTab';
      if (tabRoute.name === 'SalesTab') {
        if (!nestedRoute || nestedRoute.name === 'SalesHome') return 'SalesTab';
        return 'SalesTab';
      }
      if (tabRoute.name === 'ProductsTab') {
        if (!nestedRoute || nestedRoute.name === 'ProductsHome') {
          const scope = (nestedRoute?.params as { scope?: string } | undefined)?.scope;
          const action: SidebarNavAction = { kind: 'products', screen: 'ProductsHome', ...(scope ? { params: { scope: scope as 'raw_materials' } } : {}) };
          return findCatalogEntry(catalog, action)?.id ?? sidebarActionKey(action);
        }
        if (nestedRoute.name === 'Categories' || nestedRoute.name === 'CategoryDetail' || nestedRoute.name === 'CategoryForm' || nestedRoute.name === 'CategoriesReorder') {
          const action: SidebarNavAction = { kind: 'products', screen: 'Categories' };
          return findCatalogEntry(catalog, action)?.id ?? sidebarActionKey(action);
        }
        const mode = (nestedRoute.params as { mode?: string } | undefined)?.mode;
        const fallback: SidebarNavAction = { kind: 'products', screen: 'ProductsHome', ...(mode === 'raw_material' ? { params: { scope: 'raw_materials' } } : {}) };
        return findCatalogEntry(catalog, fallback)?.id ?? sidebarActionKey(fallback);
      }
      if (tabRoute.name === 'MoreTab') {
        if (!nestedRoute || nestedRoute.name === 'MoreHome') return 'MoreTab';
        const action: SidebarNavAction = {
          kind: 'more',
          screen: nestedRoute.name as keyof import('@/types/navigation').MoreStackParamList,
          params: nestedRoute.params as never,
        };
        return findCatalogEntry(catalog, action)?.id ?? sidebarActionKey(action);
      }
      return tabRoute.name;
    },
    [catalog],
  );

  const handleSidebarNavigate = React.useCallback(
    (action: SidebarNavAction) => {
      setSidebarOpen(false);
      setCommandOpen(false);
      const entry = findCatalogEntry(catalog, action);
      setActiveSidebarRoute(entry?.id ?? sidebarActionKey(action));
      const navigation = tabNavigationRef.current;
      if (!navigation) return;
      navigateSidebarAction(navigation, action);
    },
    [catalog],
  );

  const handleCatalogSelect = React.useCallback(
    (entry: NavCatalogEntry) => { handleSidebarNavigate(entry.nav); },
    [handleSidebarNavigate],
  );

  const tabScreenListeners = React.useCallback(
    ({ navigation, route }: { navigation: BottomTabNavigationProp<MainTabParamList>; route: { name: string } }) => ({
      focus: () => {
        tabNavigationRef.current = navigation;
        setActiveTab(route.name as keyof MainTabParamList);
        const resolved = resolveSidebarRouteFromNavState(navigation.getState() as never);
        if (resolved) setActiveSidebarRoute(resolved);
      },
      state: () => {
        tabNavigationRef.current = navigation;
        const state = navigation.getState() as { index?: number; routes?: { name: string }[] } | undefined;
        const active = state?.routes?.[state.index ?? 0];
        if (active?.name) setActiveTab(active.name as keyof MainTabParamList);
        const resolved = resolveSidebarRouteFromNavState(state as never);
        if (resolved) setActiveSidebarRoute(resolved);
      },
    }),
    [resolveSidebarRouteFromNavState],
  );

  const shellActions = useMemo(
    () => ({
      openDrawer: () => {
        if (canExpandSidebarInline) {
          setTabletSidebarCollapsed(false);
          setSidebarOpen(false);
        } else {
          setSidebarOpen(true);
        }
      },
      openCommandPalette: () => setCommandOpen(true),
      navigate: (action: SidebarNavAction) => {
        handleSidebarNavigate(action);
      },
    }),
    [canExpandSidebarInline, handleSidebarNavigate],
  );

  const handleMenuPress = React.useCallback(() => {
    if (canExpandSidebarInline) {
      setTabletSidebarCollapsed((collapsed) => !collapsed);
      setSidebarOpen(false);
      return;
    }
    setSidebarOpen(true);
  }, [canExpandSidebarInline]);

  const handleRailExpandOrOpenDrawer = React.useCallback(() => {
    if (canExpandSidebarInline) {
      setTabletSidebarCollapsed(false);
      setSidebarOpen(false);
      return;
    }
    setSidebarOpen(true);
  }, [canExpandSidebarInline]);

  const menuA11yLabel = useMemo(() => {
    if (language.startsWith('fr')) {
      return canExpandSidebarInline
        ? tabletSidebarCollapsed
          ? 'Afficher la barre latérale'
          : 'Masquer la barre latérale'
        : 'Ouvrir le menu';
    }
    if (language.startsWith('en')) {
      return canExpandSidebarInline
        ? tabletSidebarCollapsed
          ? 'Show sidebar'
          : 'Hide sidebar'
        : 'Open menu';
    }
    return canExpandSidebarInline
      ? tabletSidebarCollapsed
        ? 'إظهار القائمة الجانبية'
        : 'إخفاء القائمة الجانبية'
      : 'فتح القائمة';
  }, [canExpandSidebarInline, language, tabletSidebarCollapsed]);

  return (
    <NavShellProvider value={shellActions}>
      <View style={[styles.shell, { backgroundColor: c.canvas }]}>
        <View style={hasPersistentSideChrome ? [styles.tabletShellRow, !isRtl && styles.tabletShellRowLtr] : styles.mainRow}>
          <View style={[styles.mainContent, hasPersistentSideChrome ? contentAreaRtl : undefined]}>
            {!hideNavbar ? (
              <Navbar
                onMenuPress={handleMenuPress}
                onNavigate={handleSidebarNavigate}
                onOpenCommandPalette={() => setCommandOpen(true)}
                activeTab={activeTab}
                menuAccessibilityLabel={menuA11yLabel}
                sideChromeWidth={showPersistentSidebar ? 256 : showNavigationRail ? 76 : 0}
              />
            ) : null}
            <ImmersiveExitChip />
            <Tab.Navigator
              screenListeners={tabScreenListeners}
              tabBar={usesSideNav ? () => null : (props) => <PremiumBottomNav {...props} />}
              screenOptions={{
                headerShown: false,
                tabBarShowLabel: false,
                tabBarHideOnKeyboard: true,
                lazy: true,
                freezeOnBlur: true,
                sceneStyle: { flex: 1, minHeight: 0, overflow: 'hidden', backgroundColor: c.canvas },
              }}
              detachInactiveScreens
            >
              <Tab.Screen name="DashboardTab" component={DashboardScreen} options={{ tabBarLabel: 'الرئيسية' }} />
              {canAccessPosTab ? (
                <Tab.Screen name="POSTab" component={POSStack} options={{ tabBarLabel: 'نقطة البيع' }} />
              ) : null}
              {canAccessProductsTab ? (
                <Tab.Screen name="ProductsTab" component={ProductsStack} options={{ tabBarLabel: 'المنتجات' }} />
              ) : null}
              {canAccessSalesTab ? (
                <Tab.Screen name="SalesTab" component={SalesStack} options={{ tabBarLabel: 'المبيعات' }} />
              ) : null}
              <Tab.Screen
                name="MoreTab"
                component={MoreStack}
                options={{ tabBarLabel: 'المزيد' }}
                listeners={({ navigation }) => ({
                  tabPress: () => {
                    popTabStackToRoot(navigation, 'MoreTab', 'MoreHome');
                  },
                })}
              />
            </Tab.Navigator>
          </View>
          {showPersistentSidebar ? (
            <PersistentTabletSidebar
              activeRoute={activeSidebarRoute}
              onNavigate={handleSidebarNavigate}
              onOpenCommandPalette={() => setCommandOpen(true)}
              onCollapseToRail={() => setTabletSidebarCollapsed(true)}
            />
          ) : showNavigationRail ? (
            <TabletNavigationRail
              activeTab={activeTab}
              activeRoute={activeSidebarRoute}
              canAccessPosTab={canAccessPosTab}
              canAccessProductsTab={canAccessProductsTab}
              canAccessSalesTab={canAccessSalesTab}
              canExpandInline={canExpandSidebarInline}
              onExpandOrOpenDrawer={handleRailExpandOrOpenDrawer}
              onNavigate={handleSidebarNavigate}
              onOpenCommandPalette={() => setCommandOpen(true)}
            />
          ) : null}
        </View>
        <Sidebar
          visible={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          activeRoute={activeSidebarRoute}
          onNavigate={handleSidebarNavigate}
          onOpenCommandPalette={() => { setSidebarOpen(false); setCommandOpen(true); }}
        />
        <CommandPalette
          visible={commandOpen}
          onClose={() => setCommandOpen(false)}
          entries={catalog}
          onSelect={handleCatalogSelect}
        />
      </View>
    </NavShellProvider>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, overflow: 'visible' },
  mainRow: { flex: 1, ...flexRow, minHeight: 0 },
  tabletShellRow,
  tabletShellRowLtr: { flexDirection: 'row-reverse' },
  mainContent: { flex: 1, minWidth: 0, minHeight: 0 },
});
