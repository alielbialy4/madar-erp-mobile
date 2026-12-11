import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Text } from '@/components/ui/AppText';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppTextInput } from '@/components/ui/AppTextInput';
import { spacing, radius } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { HEADER_CHROME } from '@/constants/headerChrome';
import { flexRow, inputTextAlign, textStart } from '@/constants/layout';
import {
  SIDEBAR_BORDER,
  SIDEBAR_FOOTER_BTN_BG,
  SIDEBAR_ICON_ACTIVE_BG,
  SIDEBAR_ITEM_PRESSED_BG,
} from '@/constants/sidebarLayout';
import { useColors } from '@/hooks/useColors';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useLocaleStore } from '@/store/localeStore';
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

function getSidebarCopy(lang: string) {
  if (lang.startsWith('fr')) {
    return {
      globalScope: 'Vue globale',
      branchScope: 'Exploitation succursale',
      globalHint: 'Sélectionnez une succursale en haut pour afficher Caisse, Quarts et Cuisine.',
      searchPlaceholder: 'Filtrer les modules...',
      noMatches: 'Aucun module correspondant',
      defaultUser: 'Utilisateur',
      langSwitch: 'Changer de langue',
    };
  }
  if (lang.startsWith('en')) {
    return {
      globalScope: 'Global View',
      branchScope: 'Branch Operations',
      globalHint: 'Select a branch above to unlock POS, Shifts, Dining, and Kitchen.',
      searchPlaceholder: 'Filter modules...',
      noMatches: 'No matching modules',
      defaultUser: 'User',
      langSwitch: 'Switch language',
    };
  }
  return {
    globalScope: 'عرض عام — جميع الفروع',
    branchScope: 'تشغيل الفرع',
    globalHint: 'اختر فرعًا من الأعلى لإظهار نقطة البيع والورديات والصالة والمطبخ.',
    searchPlaceholder: 'ابحث في الوحدات...',
    noMatches: 'لا توجد وحدات مطابقة',
    defaultUser: 'المستخدم',
    langSwitch: 'تغيير اللغة',
  };
}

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
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const setLanguage = useLocaleStore((s) => s.setLanguage);
  const isSuperAdmin = Boolean(user?.is_super_admin);
  const language = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const langCode: 'ar' | 'en' | 'fr' = language.startsWith('fr') ? 'fr' : language.startsWith('en') ? 'en' : 'ar';
  const nextLanguage: 'ar' | 'en' | 'fr' = langCode === 'ar' ? 'en' : langCode === 'en' ? 'fr' : 'ar';
  const copy = useMemo(() => getSidebarCopy(language), [language]);

  const menu = useMemo(
    () =>
      buildMobileSidebarMenu(
        isSuperAdmin,
        (perm) => hasPermission(user, perm),
        viewMode,
        (feature) => hasFeature(user, feature),
        language,
      ),
    [isSuperAdmin, user, viewMode, language],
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

    const pruned = filterTree(menu);
    // Remove orphaned section headers with no following nav items
    return pruned.filter((item, idx) => {
      if (item.type !== 'section') return true;
      const next = pruned[idx + 1];
      return Boolean(next && next.type !== 'section');
    });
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

  // Auto-open matching groups while filtering
  const effectiveOpenMenus = useMemo(() => {
    if (!search.trim()) return openMenus;
    const allOpen: Record<string, boolean> = { ...openMenus };
    filteredMenu.forEach((item, index) => {
      if (item.subItems?.length) {
        allOpen[getMenuKey(item, index)] = true;
      }
    });
    return allOpen;
  }, [filteredMenu, openMenus, search]);

  const fg = c.sidebarForeground;
  const muted = c.sidebarTextMuted;
  const border = c.sidebarBorder;
  const accent = c.navDot;

  const handleNavigate = useCallback((action: SidebarNavAction) => onNavigate(action), [onNavigate]);
  const toggleGroup = useCallback((key: string) => setOpenMenus((prev) => ({ ...prev, [key]: !prev[key] })), []);

  const userName = user?.name?.trim() || copy.defaultUser;
  const userInitial = userName.charAt(0).toUpperCase() || 'M';
  const scopeLabel =
    viewMode === 'global'
      ? copy.globalScope
      : activeBranch?.name?.trim() || copy.branchScope;

  return (
    <View style={[styles.root, { backgroundColor: c.sidebar }]}>
      {/* Brand Bar — aligns with 56px top Navbar */}
      <View style={[styles.brandRow, { borderBottomColor: SIDEBAR_BORDER }]}>
        <View style={styles.brandMark}>
          <BrandLogo height={30} inverted />
        </View>
        <View style={styles.brandCopy}>
          <Text translate={false} style={[styles.brandTitle, { color: fg }]} numberOfLines={1}>
            MADAR ERP
          </Text>
          <Text style={[styles.brandSubtitle, { color: muted }]} numberOfLines={1}>
            {scopeLabel}
          </Text>
        </View>
        {headerRight}
      </View>

      {/* Dark Translucent Sidebar Search + Command Palette Shortcut */}
      <View style={styles.searchRow}>
        <View style={styles.searchField}>
          <AppIcon name="search" size={16} color={muted} />
          <AppTextInput
            value={search}
            onChangeText={setSearch}
            placeholder={copy.searchPlaceholder}
            placeholderTextColor={c.sidebarTextHint}
            returnKeyType="search"
            style={[styles.searchInput, { color: fg }]}
          />
          {search.length > 0 ? (
            <Pressable
              onPress={() => setSearch('')}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('Clear')}
            >
              <AppIcon name="close" size={15} color={muted} />
            </Pressable>
          ) : null}
        </View>
        {onOpenCommandPalette ? (
          <Pressable
            onPress={onOpenCommandPalette}
            accessibilityRole="button"
            accessibilityLabel={t('header.search')}
            style={({ pressed }) => [
              styles.paletteBtn,
              {
                backgroundColor: pressed ? SIDEBAR_ICON_ACTIVE_BG : SIDEBAR_FOOTER_BTN_BG,
                borderColor: SIDEBAR_BORDER,
              },
            ]}
          >
            <AppIcon name="bolt" size={17} color={accent} weight="fill" />
          </Pressable>
        ) : null}
      </View>

      {viewMode === 'global' ? (
        <View style={styles.scopeHint}>
          <AppIcon name="info" size={13} color={accent} />
          <Text style={[styles.scopeHintText, { color: muted }]} numberOfLines={2}>
            {copy.globalHint}
          </Text>
        </View>
      ) : null}

      {/* Navigation Tree */}
      <ScrollView
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        {filteredMenu.length === 0 ? (
          <Text style={[styles.emptyText, { color: muted }]}>{copy.noMatches}</Text>
        ) : (
          filteredMenu.map((entry, index) => (
            <SidebarTree
              key={`${entry.id ?? entry.label}-${index}`}
              item={entry}
              index={index}
              depth={0}
              activeRoute={activeRoute}
              openMenus={effectiveOpenMenus}
              onToggle={toggleGroup}
              onNavigate={handleNavigate}
              fg={fg}
              muted={muted}
              border={border}
              accent={accent}
            />
          ))
        )}
      </ScrollView>

      {/* Executive User Footer */}
      <View style={[styles.footer, { borderTopColor: SIDEBAR_BORDER }]}>
        <View style={styles.userRow}>
          <View style={[styles.userAvatar, { backgroundColor: SIDEBAR_ICON_ACTIVE_BG }]}>
            <Text translate={false} style={[styles.userAvatarText, { color: fg }]}>
              {userInitial}
            </Text>
          </View>
          <View style={styles.userCopy}>
            <Text style={[styles.userName, { color: fg }]} numberOfLines={1}>
              {userName}
            </Text>
            {user?.email ? (
              <Text translate={false} style={[styles.userEmail, { color: muted }]} numberOfLines={1}>
                {user.email}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.footerActions}>
          <FooterIcon
            icon="person-outline"
            fg={fg}
            accessibilityLabel={t('header.profile')}
            onPress={() => handleNavigate({ kind: 'more', screen: 'Profile' })}
          />
          <FooterIcon
            icon="settings"
            fg={fg}
            accessibilityLabel={t('header.settings')}
            onPress={() => handleNavigate({ kind: 'more', screen: 'Settings' })}
          />
          <FooterIcon
            icon="globe"
            badge={langCode.toUpperCase()}
            fg={fg}
            accessibilityLabel={`${copy.langSwitch} (${nextLanguage.toUpperCase()})`}
            onPress={() => {
              void setLanguage(nextLanguage);
            }}
          />
          <FooterIcon
            icon={theme === 'dark' ? 'light-mode' : 'dark-mode'}
            fg={fg}
            accessibilityLabel={t('header.theme')}
            onPress={toggleTheme}
          />
          <FooterIcon
            icon="logout"
            fg={c.danger}
            danger
            accessibilityLabel={t('header.logout')}
            onPress={() => {
              const confirmMsg =
                langCode === 'fr'
                  ? 'Voulez-vous vraiment vous déconnecter de votre session ?'
                  : langCode === 'en'
                    ? 'Are you sure you want to sign out of your account?'
                    : 'هل أنت متأكد من تسجيل الخروج من حسابك؟';
              void dialog
                .confirm({
                  title: t('header.logout'),
                  message: confirmMsg,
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

function FooterIcon({
  icon,
  badge,
  fg,
  danger = false,
  onPress,
  accessibilityLabel,
}: {
  icon: string;
  badge?: string;
  fg: string;
  danger?: boolean;
  onPress: () => void;
  accessibilityLabel: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.footerBtn,
        badge ? styles.footerBtnWide : null,
        {
          backgroundColor: pressed
            ? danger
              ? 'rgba(220, 38, 38, 0.22)'
              : SIDEBAR_ITEM_PRESSED_BG
            : danger
              ? 'rgba(220, 38, 38, 0.12)'
              : SIDEBAR_FOOTER_BTN_BG,
          borderColor: danger ? 'rgba(220, 38, 38, 0.28)' : SIDEBAR_BORDER,
        },
      ]}
    >
      <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'center', gap: 5 }}>
        <AppIcon name={icon} size={15} color={fg} />
        {badge ? (
          <Text translate={false} style={{ color: fg, fontSize: 10.5, lineHeight: 14, fontFamily: fonts.bold }}>
            {badge}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  brandRow: {
    ...flexRow,
    minHeight: HEADER_CHROME.rowHeight,
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.md + 2,
    borderBottomWidth: 1,
  },
  brandMark: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: SIDEBAR_FOOTER_BTN_BG,
    borderWidth: 1,
    borderColor: SIDEBAR_BORDER,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  brandCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  brandTitle: {
    ...textStart,
    fontSize: 14,
    letterSpacing: 0.4,
    fontFamily: fonts.bold,
  },
  brandSubtitle: {
    ...textStart,
    fontSize: 11,
    fontFamily: fonts.medium,
  },
  searchRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm + 2,
    paddingBottom: spacing.xs + 2,
  },
  searchField: {
    ...flexRow,
    flex: 1,
    minWidth: 0,
    height: 36,
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.md,
    backgroundColor: SIDEBAR_FOOTER_BTN_BG,
    borderWidth: 1,
    borderColor: SIDEBAR_BORDER,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontFamily: fonts.medium,
    paddingVertical: 0,
    textAlign: inputTextAlign,
  },
  paletteBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    flexShrink: 0,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: spacing.xxl + spacing.md,
    paddingTop: spacing.xs,
  },
  scopeHint: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs + 2,
    marginHorizontal: spacing.md,
    marginBottom: spacing.xs,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
    borderRadius: radius.md,
    backgroundColor: SIDEBAR_FOOTER_BTN_BG,
    borderWidth: 1,
    borderColor: SIDEBAR_BORDER,
  },
  scopeHintText: {
    ...textStart,
    flex: 1,
    fontSize: 10.5,
    lineHeight: 15,
    fontFamily: fonts.regular,
  },
  emptyText: {
    ...textStart,
    fontSize: 12.5,
    fontFamily: fonts.medium,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
  footer: {
    borderTopWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    gap: spacing.sm,
  },
  userRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  userAvatar: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: SIDEBAR_BORDER,
    flexShrink: 0,
  },
  userAvatarText: {
    fontSize: 13,
    fontFamily: fonts.bold,
  },
  userCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  userName: {
    ...textStart,
    fontSize: 12.5,
    fontFamily: fonts.bold,
  },
  userEmail: {
    ...textStart,
    fontSize: 11,
    fontFamily: fonts.regular,
  },
  footerActions: {
    ...flexRow,
    gap: spacing.xs + 2,
  },
  footerBtn: {
    flex: 1,
    height: 34,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  footerBtnWide: {
    flex: 1.5,
    paddingHorizontal: spacing.xs + 2,
  },
});
