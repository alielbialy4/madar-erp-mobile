import React, { useEffect, useMemo, useState } from 'react';
import { Keyboard, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { EclipseHaloNav, type EclipseDestinationItem } from '@/components/navigation/eclipse';
import { TAB_BAR_MIN_BOTTOM_INSET, resolveEclipseDockMetrics } from '@/constants/tabBar';
import { useColors } from '@/hooks/useColors';
import { useHeaderOfflineAttention } from '@/hooks/useHeaderOfflineAttention';
import { isRtlLanguage, normalizeAppLanguage } from '@/i18n/locale';
import { useThemeStore } from '@/store/themeStore';
import type { MainTabParamList } from '@/types/navigation';
import { haptics } from '@/utils/haptics';

type TabIconName = 'home' | 'point-of-sale' | 'inventory-2' | 'receipt-long' | 'apps';
type TabMeta = { ar: string; en: string; fr: string; icon: TabIconName };

const TAB_META: Record<keyof MainTabParamList, TabMeta> = {
  DashboardTab: { ar: 'الرئيسية', en: 'Home', fr: 'Accueil', icon: 'home' },
  SalesTab: { ar: 'المبيعات', en: 'Sales', fr: 'Ventes', icon: 'receipt-long' },
  POSTab: { ar: 'نقطة البيع', en: 'POS', fr: 'Caisse', icon: 'point-of-sale' },
  ProductsTab: { ar: 'المنتجات', en: 'Products', fr: 'Produits', icon: 'inventory-2' },
  MoreTab: { ar: 'العمليات', en: 'Modules', fr: 'Modules', icon: 'apps' },
};

/** Logical start-to-end order keeping POS at geometric center when 5 destinations are authorized. */
const TAB_DISPLAY_ORDER: (keyof MainTabParamList)[] = [
  'DashboardTab',
  'SalesTab',
  'POSTab',
  'ProductsTab',
  'MoreTab',
];

const TAB_ROOT_SCREENS: Partial<Record<keyof MainTabParamList, string>> = {
  POSTab: 'POSHome',
  ProductsTab: 'ProductsHome',
  SalesTab: 'SalesHome',
  MoreTab: 'MoreHome',
};

/**
 * MADAR ECLIPSE HALO X Production Bottom Navigation (Hybrid Precision Metal + Luminous Halo).
 * Uses tangent-continuous sculpted SVG cradle geometry, 5-layer orbital central POS control,
 * and interruptible upper-edge indicator morphing while preserving React Navigation state & RBAC.
 */
export function PremiumBottomNav({ state, navigation }: BottomTabBarProps) {
  const c = useColors();
  const theme = useThemeStore((s) => s.theme);
  const { i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const attention = useHeaderOfflineAttention();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const langRaw = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const normalizedLang = normalizeAppLanguage(langRaw);
  const isRtlDirection = isRtlLanguage(normalizedLang);

  const items = useMemo<EclipseDestinationItem[]>(() => {
    const routeByName = new Map<string, (typeof state.routes)[number]>();
    state.routes.forEach((route) => routeByName.set(route.name, route));

    const hasPosRoute = routeByName.has('POSTab');
    const result: EclipseDestinationItem[] = [];

    for (const routeName of TAB_DISPLAY_ORDER) {
      const route = routeByName.get(routeName);
      if (!route) continue;
      const meta = TAB_META[routeName];
      const routeIndex = state.routes.findIndex((item) => item.key === route.key);
      const focused = state.index === routeIndex;
      const isCenterPos = routeName === 'POSTab';
      const showPendingDot =
        (routeName === 'POSTab' && attention.failedPosOrders > 0) ||
        (routeName === 'MoreTab' &&
          attention.attentionCount > 0 &&
          (!hasPosRoute || attention.failedPosOrders === 0));

      result.push({
        key: route.key,
        label: meta[normalizedLang],
        icon: meta.icon,
        focused,
        isCenterPos,
        attentionDot: showPendingDot,
        onPress: () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (event.defaultPrevented) return;
          if (isCenterPos) haptics.confirm();
          else haptics.selection();

          if (focused) {
            const rootScreen = TAB_ROOT_SCREENS[routeName];
            if (rootScreen) navigation.navigate(route.name, { screen: rootScreen });
            return;
          }
          navigation.navigate(route.name);
        },
      });
    }

    return result;
  }, [
    attention.attentionCount,
    attention.failedPosOrders,
    navigation,
    normalizedLang,
    state,
  ]);

  if (keyboardVisible || items.length === 0) return null;

  const hasCenterPos = items.some((i) => i.isCenterPos);
  const metrics = resolveEclipseDockMetrics(width, hasCenterPos);
  const bottomInset = Math.max(insets.bottom, TAB_BAR_MIN_BOTTOM_INSET);

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.frame,
        {
          marginTop: hasCenterPos ? -metrics.topOverhang : 0,
          paddingBottom: bottomInset,
        },
      ]}
    >
      <EclipseHaloNav
        c={c}
        isDark={theme === 'dark'}
        availableWidth={width}
        items={items}
        isRtlDirection={isRtlDirection}
        variant="hybrid"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    alignItems: 'center',
    position: 'relative',
    zIndex: 20,
  },
});
