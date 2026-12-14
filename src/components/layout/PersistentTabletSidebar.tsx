import React from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { sidebarAreaRtl } from '@/constants/layout';
import { TABLET_RAIL_WIDTH } from '@/constants/sidebarLayout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import { useAuthStore } from '@/store/authStore';
import { useThemeStore } from '@/store/themeStore';
import { hasPermission } from '@/utils/permissions';
import type { SidebarNavAction } from '@/navigation/sidebarNavMap';

type Props = {
  activeRoute?: string;
  onNavigate: (action: SidebarNavAction) => void;
  onOpenCommandPalette?: () => void;
  onOpenDrawer?: () => void;
};

type RailItem = {
  id: string;
  label: string;
  icon: 'home' | 'point-of-sale' | 'receipt-long' | 'inventory-2' | 'apps';
  action: SidebarNavAction;
};

const RAIL_ITEMS: RailItem[] = [
  { id: 'DashboardTab', label: 'الرئيسية', icon: 'home', action: { kind: 'tab', tab: 'DashboardTab' } },
  { id: 'POSTab', label: 'نقطة البيع', icon: 'point-of-sale', action: { kind: 'tab', tab: 'POSTab' } },
  { id: 'SalesTab', label: 'المبيعات', icon: 'receipt-long', action: { kind: 'tab', tab: 'SalesTab' } },
  { id: 'ProductsTab', label: 'المنتجات', icon: 'inventory-2', action: { kind: 'tab', tab: 'ProductsTab' } },
  { id: 'MoreTab', label: 'العمليات', icon: 'apps', action: { kind: 'tab', tab: 'MoreTab' } },
];

/**
 * MADAR Signature Editorial 2.0 — Ultra-Slim 68px Signature Navy Tablet Rail.
 * Maximizes workspace canvas while keeping primary modules, Command Palette, and theme toggle 1 tap away.
 */
export function PersistentTabletSidebar({
  activeRoute,
  onNavigate,
  onOpenCommandPalette,
  onOpenDrawer,
}: Props) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const user = useAuthStore((s) => s.user);
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);

  if (width < 900) return null;

  const canPosTab = hasPermission(user, ['open_shift', 'process_sales', 'access_admin_routes']);
  const canProductsTab = hasPermission(user, ['view_products', 'manage_products', 'access_admin_routes']);
  const canSalesTab = hasPermission(user, ['view_sales', 'process_sales', 'access_admin_routes']);
  const visibleItems = RAIL_ITEMS.filter((item) => {
    if (item.id === 'POSTab') return canPosTab;
    if (item.id === 'ProductsTab') return canProductsTab;
    if (item.id === 'SalesTab') return canSalesTab;
    return true;
  });

  return (
    <View
      style={[
        styles.rail,
        {
          ...sidebarAreaRtl,
          width: TABLET_RAIL_WIDTH,
          backgroundColor: c.sidebar,
          borderColor: c.sidebarBorder,
          paddingTop: Math.max(insets.top, spacing.md),
          paddingBottom: Math.max(insets.bottom, spacing.md),
        },
      ]}
    >
      <View style={styles.topGroup}>
        <Pressable
          onPress={() => onNavigate({ kind: 'tab', tab: 'DashboardTab' })}
          accessibilityRole="button"
          accessibilityLabel="MADAR"
          style={[styles.monogram, { backgroundColor: c.brandAccent }]}
        >
          <BrandLogo height={22} inverted />
        </Pressable>

        {onOpenDrawer ? (
          <Pressable
            onPress={onOpenDrawer}
            accessibilityRole="button"
            accessibilityLabel="القائمة الكاملة"
            style={({ pressed }) => [
              styles.railBtn,
              { backgroundColor: pressed ? c.elevatedNavy : 'transparent' },
            ]}
          >
            <AppIcon name="menu" size={20} color={c.sidebarTextMuted} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.navGroup}>
        {visibleItems.map((item) => {
          const active = activeRoute === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => onNavigate(item.action)}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [
                styles.railBtn,
                {
                  backgroundColor: active
                    ? c.sidebarAccent
                    : pressed
                      ? c.elevatedNavy
                      : 'transparent',
                },
              ]}
            >
              <AppIcon
                name={item.icon}
                size={22}
                color={active ? c.onPrimary : c.sidebarTextMuted}
                weight={active ? 'fill' : 'regular'}
              />
            </Pressable>
          );
        })}
      </View>

      <View style={styles.bottomGroup}>
        {onOpenCommandPalette ? (
          <Pressable
            onPress={onOpenCommandPalette}
            accessibilityRole="button"
            accessibilityLabel="بحث سريع"
            style={({ pressed }) => [
              styles.railBtn,
              { backgroundColor: pressed ? c.elevatedNavy : 'transparent' },
            ]}
          >
            <AppIcon name="search" size={20} color={c.sidebarTextMuted} />
          </Pressable>
        ) : null}

        <Pressable
          onPress={toggleTheme}
          accessibilityRole="button"
          accessibilityLabel={theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}
          style={({ pressed }) => [
            styles.railBtn,
            { backgroundColor: pressed ? c.elevatedNavy : 'transparent' },
          ]}
        >
          <AppIcon
            name={theme === 'dark' ? 'light-mode' : 'dark-mode'}
            size={20}
            color={c.sidebarTextMuted}
          />
        </Pressable>

        <Pressable
          onPress={() => onNavigate({ kind: 'more', screen: 'Settings' })}
          accessibilityRole="button"
          accessibilityLabel="الإعدادات"
          style={({ pressed }) => [
            styles.railBtn,
            { backgroundColor: pressed ? c.elevatedNavy : 'transparent' },
          ]}
        >
          <AppIcon name="settings" size={20} color={c.sidebarTextMuted} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rail: {
    alignItems: 'center',
    justifyContent: 'space-between',
    borderLeftWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.xs,
  },
  topGroup: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  monogram: {
    width: 42,
    height: 42,
    borderRadius: radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monogramText: {
    fontFamily: fonts.bold,
    fontSize: 15,
    letterSpacing: -0.4,
  },
  navGroup: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  bottomGroup: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  railBtn: {
    width: 46,
    height: 46,
    borderRadius: radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
