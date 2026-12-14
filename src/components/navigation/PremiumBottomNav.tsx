import React from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { useColors } from '@/hooks/useColors';
import { flexRow, appWritingDirection } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { useAuthStore } from '@/store/authStore';
import { hasPermission } from '@/utils/permissions';
import {
  TAB_BAR_DOCK_HEIGHT,
  TAB_BAR_FLOAT_GAP,
  TAB_BAR_HORIZONTAL_MARGIN,
  TAB_BAR_MIN_BOTTOM_INSET,
} from '@/constants/tabBar';
import type { MainTabParamList } from '@/types/navigation';

type TabIconName = 'home' | 'point-of-sale' | 'inventory-2' | 'receipt-long' | 'apps';
type TabMeta = { label: string; icon: TabIconName };

const TAB_META: Record<keyof MainTabParamList, TabMeta> = {
  DashboardTab: { label: 'الرئيسية', icon: 'home' },
  POSTab: { label: 'نقطة البيع', icon: 'point-of-sale' },
  ProductsTab: { label: 'المنتجات', icon: 'inventory-2' },
  SalesTab: { label: 'المبيعات', icon: 'receipt-long' },
  MoreTab: { label: 'المزيد', icon: 'apps' },
};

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

function triggerTabHaptic() {
  if (Platform.OS === 'web') return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/**
 * MADAR Signature Editorial 2.0 — Eclipse Halo X Smartphone Dock.
 * Floating Signature Navy capsule with a centered Signature Orange Halo orb for POS.
 */
export function PremiumBottomNav({ state, navigation }: BottomTabBarProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const canPosTab = hasPermission(user, ['process_sales', 'manage_dining']);
  const canProductsTab = hasPermission(user, ['view_products', 'manage_products', 'access_admin_routes']);
  const canSalesTab = hasPermission(user, ['process_sales', 'manage_layaway']);
  const allowedTabs = new Set<keyof MainTabParamList>([
    'DashboardTab',
    'MoreTab',
    ...(canPosTab ? (['POSTab'] as const) : []),
    ...(canProductsTab ? (['ProductsTab'] as const) : []),
    ...(canSalesTab ? (['SalesTab'] as const) : []),
  ]);
  const routeByName = new Map<string, (typeof state.routes)[number]>();
  state.routes.forEach((route) => routeByName.set(route.name, route));

  const bottomPad = Math.max(insets.bottom, TAB_BAR_MIN_BOTTOM_INSET);

  return (
    <View
      style={[
        styles.wrapper,
        {
          pointerEvents: 'box-none',
          paddingBottom: bottomPad,
          paddingHorizontal: TAB_BAR_HORIZONTAL_MARGIN,
          paddingTop: TAB_BAR_FLOAT_GAP,
        },
      ]}
    >
      <View
        style={[
          styles.dock,
          {
            backgroundColor: c.signatureNavy,
            borderColor: c.elevatedNavy,
            ...(Platform.OS === 'web'
              ? { boxShadow: '0 8px 18px rgba(16, 22, 50, 0.22)' }
              : { shadowColor: c.signatureNavy }),
          },
        ]}
      >
        {TAB_DISPLAY_ORDER.filter((routeName) => allowedTabs.has(routeName)).map((routeName) => {
          const route = routeByName.get(routeName);
          if (!route) return null;
          const meta = TAB_META[routeName];
          const routeIndex = state.routes.findIndex((item) => item.key === route.key);
          const focused = state.index === routeIndex;
          const isHalo = routeName === 'POSTab';

          const onPress = () => {
            triggerTabHaptic();
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (event.defaultPrevented) return;
            if (focused) {
              const rootScreen = TAB_ROOT_SCREENS[routeName];
              if (rootScreen) navigation.navigate(route.name, { screen: rootScreen });
              return;
            }
            navigation.navigate(route.name);
          };

          if (isHalo) {
            return (
              <View key={route.key} style={styles.haloSlot}>
                <Pressable
                  onPress={onPress}
                  accessibilityRole="button"
                  accessibilityLabel={meta.label}
                  accessibilityState={{ selected: focused }}
                  style={({ pressed }) => [
                    styles.haloButton,
                    {
                      backgroundColor: pressed ? c.primaryPressed : c.brandAccent,
                      borderColor: c.surface,
                      ...(Platform.OS === 'web'
                        ? { boxShadow: '0 6px 14px rgba(232, 85, 46, 0.38)' }
                        : { shadowColor: c.brandAccent }),
                      transform: [{ scale: pressed ? 0.94 : 1 }],
                    },
                  ]}
                >
                  <AppIcon
                    name={meta.icon}
                    size={24}
                    color={c.onPrimary}
                    weight="fill"
                  />
                </Pressable>
              </View>
            );
          }

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              accessibilityRole="button"
              accessibilityLabel={meta.label}
              accessibilityState={{ selected: focused }}
              style={({ pressed }) => [
                styles.tab,
                focused && { backgroundColor: c.elevatedNavy },
                pressed && { opacity: 0.84 },
              ]}
            >
              <AppIcon
                name={meta.icon}
                size={20}
                color={focused ? c.onPrimary : c.tabBarInactive}
                weight={focused ? 'fill' : 'regular'}
              />
              <AppText
                style={[
                  styles.label,
                  {
                    color: focused ? c.onPrimary : c.tabBarInactive,
                    fontFamily: focused ? fonts.bold : fonts.medium,
                  },
                ]}
                numberOfLines={1}
              >
                {meta.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 40,
  },
  dock: {
    ...flexRow,
    height: TAB_BAR_DOCK_HEIGHT,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    gap: spacing.xs,
    ...(Platform.OS === 'web'
      ? {}
      : {
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.22,
          shadowRadius: 18,
          elevation: 10,
        }),
  },
  tab: {
    flex: 1,
    minWidth: 0,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: radius.pill,
    paddingHorizontal: 4,
  },
  haloSlot: {
    width: 64,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -22,
  },
  haloButton: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web'
      ? {}
      : {
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.34,
          shadowRadius: 12,
          elevation: 12,
        }),
  },
  label: {
    fontFamily: fonts.medium,
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
    writingDirection: appWritingDirection,
  },
});
