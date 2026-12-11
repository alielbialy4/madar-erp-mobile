import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { useColors } from '@/hooks/useColors';
import { useHeaderOfflineAttention } from '@/hooks/useHeaderOfflineAttention';
import { elevation } from '@/constants/elevation';
import { flexRow, appWritingDirection } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import {
  TAB_BAR_DOCK_HEIGHT,
  TAB_BAR_FLOAT_GAP,
  TAB_BAR_HORIZONTAL_MARGIN,
  TAB_BAR_MIN_BOTTOM_INSET,
} from '@/constants/tabBar';
import { haptics } from '@/utils/haptics';
import type { MainTabParamList } from '@/types/navigation';

type TabIconName = 'home' | 'point-of-sale' | 'inventory-2' | 'receipt-long' | 'apps';
type TabMeta = { ar: string; en: string; fr: string; icon: TabIconName };

const TAB_META: Record<keyof MainTabParamList, TabMeta> = {
  DashboardTab: { ar: 'الرئيسية', en: 'Home', fr: 'Accueil', icon: 'home' },
  POSTab: { ar: 'نقطة البيع', en: 'POS', fr: 'Caisse', icon: 'point-of-sale' },
  ProductsTab: { ar: 'المنتجات', en: 'Products', fr: 'Produits', icon: 'inventory-2' },
  SalesTab: { ar: 'المبيعات', en: 'Sales', fr: 'Ventes', icon: 'receipt-long' },
  MoreTab: { ar: 'العمليات', en: 'Modules', fr: 'Modules', icon: 'apps' },
};

const TAB_DISPLAY_ORDER: (keyof MainTabParamList)[] = [
  'DashboardTab',
  'POSTab',
  'SalesTab',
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
 * MADAR SIGNATURE Floating Deep Navy Bottom Dock.
 * Framed inside a canvas safe container so screens and sticky footers sit
 * cleanly above the dock without obscured content.
 */
export function PremiumBottomNav({ state, navigation }: BottomTabBarProps) {
  const c = useColors();
  const { i18n } = useTranslation();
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

  if (keyboardVisible) return null;

  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const langKey: 'ar' | 'en' | 'fr' = lang.startsWith('fr') ? 'fr' : lang.startsWith('en') ? 'en' : 'ar';

  const routeByName = new Map<string, (typeof state.routes)[number]>();
  state.routes.forEach((route) => routeByName.set(route.name, route));

  return (
    <View
      style={[
        styles.frame,
        {
          backgroundColor: c.canvas,
          paddingTop: TAB_BAR_FLOAT_GAP,
          paddingHorizontal: TAB_BAR_HORIZONTAL_MARGIN,
          paddingBottom: Math.max(insets.bottom, TAB_BAR_MIN_BOTTOM_INSET + 2),
        },
      ]}
    >
      <View
        style={[
          styles.dock,
          {
            backgroundColor: c.dockBg,
            borderColor: c.dockBorder,
          },
          elevation(c, 'lg'),
        ]}
      >
        {TAB_DISPLAY_ORDER.map((routeName) => {
          const route = routeByName.get(routeName);
          if (!route) return null;
          const meta = TAB_META[routeName];
          const label = meta[langKey];
          const routeIndex = state.routes.findIndex((item) => item.key === route.key);
          const focused = state.index === routeIndex;
          const showPendingDot =
            (routeName === 'POSTab' && attention.failedPosOrders > 0) ||
            (routeName === 'MoreTab' && attention.attentionCount > 0 && attention.failedPosOrders === 0);

          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (event.defaultPrevented) return;
            haptics.selection();
            if (focused) {
              const rootScreen = TAB_ROOT_SCREENS[routeName];
              if (rootScreen) navigation.navigate(route.name, { screen: rootScreen });
              return;
            }
            navigation.navigate(route.name);
          };

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: focused }}
              style={({ pressed }) => [
                styles.tab,
                pressed && !focused && { backgroundColor: 'rgba(255, 255, 255, 0.06)' },
              ]}
            >
              <View
                style={[
                  styles.iconPill,
                  focused && {
                    backgroundColor: c.dockActivePill,
                    borderColor: 'rgba(255, 255, 255, 0.14)',
                    borderWidth: 1,
                  },
                ]}
              >
                <AppIcon
                  name={meta.icon}
                  size={19}
                  color={focused ? c.dockFgActive : c.dockFgInactive}
                  weight={focused ? 'fill' : 'regular'}
                />
                {showPendingDot ? (
                  <View
                    style={[
                      styles.attentionDot,
                      {
                        backgroundColor: c.warning,
                        borderColor: c.dockBg,
                      },
                    ]}
                  />
                ) : null}
              </View>
              <AppText
                style={[
                  styles.label,
                  {
                    color: focused ? c.dockFgActive : c.dockFgInactive,
                    fontFamily: focused ? fonts.bold : fonts.medium,
                  },
                ]}
                numberOfLines={1}
              >
                {label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
  },
  dock: {
    ...flexRow,
    height: TAB_BAR_DOCK_HEIGHT,
    borderRadius: radius.dock,
    borderWidth: 1,
    alignItems: 'center',
    paddingHorizontal: spacing.xs + 2,
    gap: 2,
  },
  tab: {
    flex: 1,
    minWidth: 0,
    height: TAB_BAR_DOCK_HEIGHT - 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: radius.card,
  },
  iconPill: {
    width: 44,
    height: 28,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  attentionDot: {
    position: 'absolute',
    top: 2,
    end: 7,
    width: 7,
    height: 7,
    borderRadius: radius.pill,
    borderWidth: 1.5,
  },
  label: {
    fontFamily: fonts.medium,
    fontSize: 10.5,
    lineHeight: 13,
    textAlign: 'center',
    writingDirection: appWritingDirection,
  },
});
