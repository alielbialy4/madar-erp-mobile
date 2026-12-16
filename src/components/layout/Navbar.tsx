import React from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { BranchSwitcher } from '@/components/layout/BranchSwitcher';
import { HeaderEndTools, HeaderGhostIcon } from '@/components/layout/header';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { useColors } from '@/hooks/useColors';
import { flexRow, textStart } from '@/constants/layout';
import { HEADER_CHROME } from '@/constants/headerChrome';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';
import type { SidebarNavAction } from '@/navigation/sidebarNavMap';
import { useAuthStore } from '@/store/authStore';
import { hasPermission } from '@/utils/permissions';

type Props = {
  onMenuPress: () => void;
  onNavigate: (action: SidebarNavAction) => void;
  onOpenCommandPalette?: () => void;
  menuAccessibilityLabel?: string;
  activeTab?: string;
};

export function Navbar({
  onMenuPress,
  onNavigate,
  onOpenCommandPalette,
  menuAccessibilityLabel,
  activeTab,
}: Props) {
  const { t } = useTranslation();
  const c = useColors();
  const user = useAuthStore((s) => s.user);
  const canOpenPos = hasPermission(user, ['process_sales', 'manage_dining']);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const tier = getProductLayoutTier(width);
  const tablet = width >= 900;
  const wideTablet = width >= 1160;
  /** Keep selected branch name visible down to 340px; collapse to icon only on ultra-narrow viewports. */
  const branchDensity = width < 340 ? 'icon' : 'pill';
  const branchPill = width >= 600;
  const showHeaderShortcutIcons = !tablet && width >= 460;
  const gap = tablet ? HEADER_CHROME.gapTablet : HEADER_CHROME.gapPhone;

  return (
    <View
      style={[
        styles.root,
        {
          paddingTop: insets.top,
          paddingHorizontal: tablet
            ? HEADER_CHROME.horizontalPaddingTablet
            : HEADER_CHROME.horizontalPaddingPhone,
          backgroundColor: c.surfaceHeader,
          borderBottomColor: c.borderSubtle,
        },
      ]}
    >
      <View style={[styles.row, { gap }]}>
        <View style={[styles.startCluster, { gap }]}>
          <HeaderGhostIcon
            label={menuAccessibilityLabel ?? t('header.openMenu')}
            icon="menu"
            onPress={onMenuPress}
          />
          {tablet ? (
            <View style={styles.brandInline}>
              <AppText style={[styles.brandWordmark, { color: c.text }]}>MADAR 2.0</AppText>
              {wideTablet && onOpenCommandPalette ? (
                <Pressable
                  onPress={onOpenCommandPalette}
                  accessibilityRole="button"
                  accessibilityLabel={t('header.search')}
                  style={({ pressed }) => [
                    styles.searchPill,
                    {
                      backgroundColor: pressed ? c.surfaceHover : c.background,
                      borderColor: c.border,
                    },
                  ]}
                >
                  <AppIcon name="search" size={16} color={c.textCaption} />
                  <AppText style={[styles.searchPillText, { color: c.textCaption }]} numberOfLines={1}>
                    {t('header.search')}
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          ) : showHeaderShortcutIcons ? (
            <>
              <HeaderGhostIcon
                label={t('Home')}
                icon="home"
                selected={activeTab === 'DashboardTab'}
                onPress={() => onNavigate({ kind: 'tab', tab: 'DashboardTab' })}
              />
              {canOpenPos ? (
                <HeaderGhostIcon
                  label={t('POS title')}
                  icon="point-of-sale"
                  selected={activeTab === 'POSTab'}
                  onPress={() => onNavigate({ kind: 'tab', tab: 'POSTab' })}
                />
              ) : null}
            </>
          ) : null}
        </View>

        <View style={[styles.endCluster, { gap }]}>
          {/* shrink-0: branch must never collapse into the status/sync chip */}
          <View
            style={[
              styles.branchWrap,
              branchDensity === 'icon'
                ? styles.branchWrapIcon
                : branchPill
                  ? [styles.branchWrapPill, width < 1120 && styles.branchWrapTabletTight]
                  : styles.branchWrapPhonePill,
            ]}
          >
            <BranchSwitcher density={branchDensity} />
          </View>

          {/* Scroll only when tools genuinely overflow — never collapse width to 0 via flex: 1 + flexGrow: 0 */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            bounces={false}
            style={styles.toolsScroll}
            contentContainerStyle={styles.toolsScrollContent}
          >
            <HeaderEndTools
              onNavigate={onNavigate}
              onOpenCommandPalette={onOpenCommandPalette}
              compact={width < 460}
              showLabels={width >= 1400}
              showSeparators={tier === 'largeTablet'}
              include={
                tablet
                  ? { user: false }
                  : {
                      search: width >= 540,
                      language: false,
                      theme: false,
                      fullscreen: false,
                      user: false,
                    }
              }
            />
          </ScrollView>

          <HeaderEndTools
            onNavigate={onNavigate}
            showLabels={width >= 1400}
            include={{
              sync: false,
              search: false,
              notifications: false,
              language: false,
              theme: false,
              fullscreen: false,
              user: true,
            }}
          />

          {tablet && canOpenPos ? (
            <Pressable
              onPress={() => onNavigate({ kind: 'tab', tab: 'POSTab' })}
              accessibilityRole="button"
              accessibilityLabel={t('POS title')}
              style={({ pressed }) => [
                styles.posCta,
                { backgroundColor: pressed ? c.primaryPressed : c.primary },
              ]}
            >
              <AppIcon name="point-of-sale" size={16} color={c.onPrimary} weight="fill" />
              <AppText style={[styles.posCtaText, { color: c.onPrimary }]} numberOfLines={1}>
                {t('POS title')}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { borderBottomWidth: StyleSheet.hairlineWidth, zIndex: 30, width: '100%', overflow: 'hidden' },
  row: {
    ...flexRow,
    minHeight: HEADER_CHROME.rowHeight,
    alignItems: 'center',
    justifyContent: 'space-between',
    minWidth: 0,
  },
  startCluster: {
    ...flexRow,
    alignItems: 'center',
    flexShrink: 0,
  },
  endCluster: {
    ...flexRow,
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  branchWrap: {
    flexGrow: 0,
    flexShrink: 0,
    overflow: 'hidden',
    zIndex: 2,
  },
  branchWrapIcon: {
    width: HEADER_CHROME.iconOnlySize,
    height: HEADER_CHROME.iconOnlySize,
  },
  branchWrapPill: {
    maxWidth: HEADER_CHROME.pillMaxWidth,
    flexShrink: 0,
  },
  branchWrapTabletTight: {
    maxWidth: 152,
    flexShrink: 1,
  },
  branchWrapPhonePill: {
    maxWidth: 185,
    flexShrink: 1,
    minWidth: 0,
  },
  toolsScroll: {
    flexGrow: 0,
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '100%',
  },
  toolsScrollContent: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  brandInline: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.md,
  },
  brandWordmark: {
    fontFamily: fonts.bold,
    fontSize: 15,
    letterSpacing: -0.3,
  },
  searchPill: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs,
    height: 36,
    minWidth: 200,
    maxWidth: 280,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  searchPillText: {
    ...textStart,
    fontFamily: fonts.medium,
    fontSize: 12,
    flex: 1,
  },
  posCta: {
    ...flexRow,
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    flexShrink: 0,
  },
  posCtaText: {
    fontFamily: fonts.bold,
    fontSize: 12,
  },
});
