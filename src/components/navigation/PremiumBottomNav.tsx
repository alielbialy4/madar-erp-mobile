import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { useColors } from '@/hooks/useColors';
import { flexRow, appWritingDirection } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { TAB_BAR_DOCK_HEIGHT, TAB_BAR_MIN_BOTTOM_INSET } from '@/constants/tabBar';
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

export function PremiumBottomNav({ state, navigation }: BottomTabBarProps) {
  const c = useColors();
  const { i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const langKey: 'ar' | 'en' | 'fr' = lang.startsWith('fr') ? 'fr' : lang.startsWith('en') ? 'en' : 'ar';

  const routeByName = new Map<string, (typeof state.routes)[number]>();
  state.routes.forEach((route) => routeByName.set(route.name, route));

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: c.surface,
          borderTopColor: c.border,
          paddingBottom: Math.max(insets.bottom, TAB_BAR_MIN_BOTTOM_INSET),
        },
      ]}
    >
      <View style={styles.tabs}>
        {TAB_DISPLAY_ORDER.map((routeName) => {
          const route = routeByName.get(routeName);
          if (!route) return null;
          const meta = TAB_META[routeName];
          const label = meta[langKey];
          const routeIndex = state.routes.findIndex((item) => item.key === route.key);
          const focused = state.index === routeIndex;

          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (event.defaultPrevented) return;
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
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: focused }}
              style={({ pressed }) => [styles.tab, pressed && { backgroundColor: c.surfaceMuted }]}
            >
              <View
                style={[
                  styles.iconPill,
                  focused && { backgroundColor: c.softPrimary },
                ]}
              >
                <AppIcon
                  name={meta.icon}
                  size={20}
                  color={focused ? c.accent : c.textMuted}
                  weight={focused ? 'fill' : 'regular'}
                />
              </View>
              <AppText
                style={[
                  styles.label,
                  {
                    color: focused ? c.accent : c.textMuted,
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
  root: {
    width: '100%',
    borderTopWidth: 1,
  },
  tabs: {
    ...flexRow,
    height: TAB_BAR_DOCK_HEIGHT,
    alignItems: 'center',
    paddingHorizontal: spacing.xs,
    gap: 2,
  },
  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    borderRadius: radius.md,
  },
  iconPill: {
    width: 44,
    height: 28,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: fonts.medium,
    fontSize: 10.5,
    lineHeight: 13,
    textAlign: 'center',
    writingDirection: appWritingDirection,
  },
});
