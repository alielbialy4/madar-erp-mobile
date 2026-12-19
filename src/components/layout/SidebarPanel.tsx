import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Text } from '@/components/ui/AppText';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppInput } from '@/components/ui/AppInput';
import { spacing, radius } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { usePosStore } from '@/store/posStore';
import { useThemeStore } from '@/store/themeStore';
import { hasFeature, hasPermission } from '@/utils/permissions';
import { buildMobileSidebarMenu, type MobileSidebarMenuItem } from '@/navigation/buildSidebarMenu';
import { hasActiveDescendant, getMenuKey, SidebarTree } from './sidebarParts';
import type { SidebarNavAction } from '@/navigation/sidebarNavMap';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { useAppDialog } from '@/components/feedback';
import { useTranslation } from 'react-i18next';

export type SidebarPanelProps = {
  activeRoute?: string;
  onNavigate: (action: SidebarNavAction) => void;
  onOpenCommandPalette?: () => void;
  headerRight?: React.ReactNode;
  /** Expand groups containing the active route (drawer open). */
  expandActiveGroups?: boolean;
};

export function SidebarPanel({
  activeRoute,
  onNavigate,
  onOpenCommandPalette,
  headerRight,
  expandActiveGroups = false,
}: SidebarPanelProps) {
  const c = useColors();
  const { t, i18n } = useTranslation();
  const dialog = useAppDialog();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const viewMode = useBranchStore((s) => s.viewMode);
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const isSuperAdmin = Boolean(user?.is_super_admin);

  const menu = useMemo(
    () => buildMobileSidebarMenu(isSuperAdmin, (perm) => hasPermission(user, perm), viewMode, (feature) => hasFeature(user, feature)),
    [isSuperAdmin, user, viewMode],
  );

  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');

  const filteredMenu = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return menu;
    const filterTree = (items: MobileSidebarMenuItem[]): MobileSidebarMenuItem[] =>
      items
        .map((item) => {
          if (item.type === 'section') return item;
          const labelMatch = item.label.toLowerCase().includes(q);
          const subs = item.subItems ? filterTree(item.subItems) : undefined;
          if (labelMatch || (subs && subs.length > 0)) return { ...item, subItems: subs };
          return null;
        })
        .filter(Boolean) as MobileSidebarMenuItem[];
    return filterTree(menu);
  }, [menu, search]);

  useEffect(() => {
    if (!expandActiveGroups) return;
    const defaults: Record<string, boolean> = {};
    menu.forEach((item, index) => {
      if (item.subItems?.length && hasActiveDescendant(item, activeRoute)) {
        defaults[getMenuKey(item, index)] = true;
      }
    });
    setOpenMenus((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const [key, value] of Object.entries(defaults)) {
        if (value && !next[key]) {
          next[key] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [expandActiveGroups, activeRoute, menu]);

  const fg = c.text;
  const muted = c.textMuted;
  const border = c.borderSubtle;
  const accent = c.primary;

  const handleNavigate = useCallback((action: SidebarNavAction) => onNavigate(action), [onNavigate]);
  const toggleGroup = useCallback((key: string) => setOpenMenus((prev) => ({ ...prev, [key]: !prev[key] })), []);

  return (
    <View style={[styles.root, { backgroundColor: c.surface }]}>
      <View style={styles.brandRow}>
        <View style={styles.brandMark}>
          <BrandLogo height={32} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ ...textStart, color: fg, fontSize: 15, fontFamily: fonts.bold }} numberOfLines={1}>
            Madar ERP
          </Text>
          <Text style={{ ...textStart, color: muted, fontSize: 10, fontFamily: fonts.medium }} numberOfLines={1}>
            {viewMode === 'global' ? 'عرض عام' : 'تشغيل الفرع'}
          </Text>
        </View>
        {headerRight}
      </View>

      <View style={styles.searchRow}>
        <View style={{ flex: 1 }}>
          <AppInput
            value={search}
            onChangeText={setSearch}
            placeholder="ابحث في الوحدات..."
            prefixIcon="search"
            returnKeyType="search"
          />
        </View>
        {onOpenCommandPalette ? (
          <Pressable
            onPress={onOpenCommandPalette}
            accessibilityRole="button"
            accessibilityLabel={t('header.search')}
            style={[styles.paletteBtn, { backgroundColor: c.surfaceMuted, borderColor: border }]}
          >
            <MaterialIcons name="travel-explore" size={18} color={fg} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: spacing.lg, paddingTop: spacing.xs, gap: 2 }}
      >
        {filteredMenu.map((entry, index) => (
          <SidebarTree
            key={`${entry.id ?? entry.label}-${index}`}
            item={entry}
            index={index}
            depth={0}
            activeRoute={activeRoute}
            openMenus={openMenus}
            onToggle={toggleGroup}
            onNavigate={handleNavigate}
            fg={fg}
            muted={muted}
            border={border}
            accent={accent}
          />
        ))}
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: border, backgroundColor: c.surfaceMuted }]}>
        <Pressable
          onPress={() => handleNavigate({ kind: 'more', screen: 'Profile' })}
          accessibilityRole="button"
          accessibilityLabel={t('header.profile')}
          style={({ pressed }) => [
            styles.userCard,
            {
              backgroundColor: c.surface,
              borderColor: border,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <View style={[styles.userAvatar, { backgroundColor: c.brandAccent }]}>
            <Text style={styles.userAvatarText}>
              {(user?.name ?? 'U').trim().charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={styles.userMeta}>
            <Text style={[styles.userName, { color: fg }]} numberOfLines={1}>
              {user?.name ?? 'المستخدم'}
            </Text>
            {user?.email ? (
              <Text style={[styles.userSub, { color: muted }]} numberOfLines={1}>
                {user.email}
              </Text>
            ) : null}
          </View>
          <MaterialIcons name="person-outline" size={18} color={muted} />
        </Pressable>

        <View style={[flexRow, styles.footerActions]}>
          <FooterActionPill
            icon="settings"
            label={t('header.settings')}
            fg={fg}
            bg={c.surface}
            border={border}
            onPress={() => handleNavigate({ kind: 'more', screen: 'Settings' })}
          />
          <Pressable
            onPress={toggleTheme}
            accessibilityRole="button"
            accessibilityLabel={t('header.theme')}
            style={({ pressed }) => [
              styles.themeToggleBtn,
              {
                backgroundColor: theme === 'dark' ? 'rgba(245,158,11,0.16)' : c.surface,
                borderColor: theme === 'dark' ? 'rgba(245,158,11,0.4)' : border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <MaterialIcons
              name={theme === 'dark' ? 'wb-sunny' : 'nightlight-round'}
              size={19}
              color={theme === 'dark' ? '#F59E0B' : c.primary}
            />
          </Pressable>
          <FooterActionPill
            icon="logout"
            label={i18n.language === 'en' ? 'Logout' : 'خروج'}
            fg={c.danger}
            bg={c.softDanger}
            border={c.softDangerBorder}
            onPress={() => {
              const pendingCount = usePosStore.getState().pendingOrders.length;
              const logoutMsg =
                pendingCount > 0
                  ? `هل تريد إنهاء الجلسة الحالية من التطبيق؟\n\nتنبيه: يوجد ${pendingCount} طلبات أوفلاين غير مزامنة على هذا الجهاز. ستبقى محفوظة محلياً ولن تُفقد، ويُفضّل مزامنتها قبل تسجيل الخروج.`
                  : 'هل تريد إنهاء الجلسة الحالية من التطبيق؟';
              void dialog
                .confirm({
                  title: t('header.logout'),
                  message: logoutMsg,
                  confirmLabel: t('header.logout'),
                  cancelLabel: t('header.cancel'),
                  destructive: true,
                  icon: 'logout',
                })
                .then((ok) => {
                  if (ok) void logout();
                });
            }}
          />
        </View>
      </View>
    </View>
  );
}

function FooterActionPill({
  icon,
  label,
  fg,
  bg,
  border,
  onPress,
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  fg: string;
  bg: string;
  border: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.footerBtn,
        { backgroundColor: bg, borderColor: border, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <MaterialIcons name={icon} size={16} color={fg} />
      <Text style={[styles.footerBtnLabel, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  brandRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  brandMark: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  searchRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  paletteBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  footer: {
    borderTopWidth: 1,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm + 2,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  userCard: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  userAvatar: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  userAvatarText: {
    color: '#FFFFFF',
    fontFamily: fonts.bold,
    fontSize: 14,
  },
  userMeta: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  userName: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.bold,
  },
  userSub: {
    ...textStart,
    fontSize: 11,
  },
  footerActions: { gap: spacing.xs },
  footerBtn: {
    ...flexRow,
    flex: 1,
    minHeight: 38,
    paddingHorizontal: spacing.xs + 2,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: StyleSheet.hairlineWidth,
  },
  footerBtnLabel: {
    fontSize: 11.5,
    fontFamily: fonts.medium,
  },
  themeToggleBtn: {
    width: 42,
    minHeight: 38,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
