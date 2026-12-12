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
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { HEADER_CHROME } from '@/constants/headerChrome';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';
import type { SidebarNavAction } from '@/navigation/sidebarNavMap';

type Props = {
  onMenuPress: () => void;
  onNavigate: (action: SidebarNavAction) => void;
  onOpenCommandPalette?: () => void;
  menuAccessibilityLabel?: string;
  activeTab?: string;
  sideChromeWidth?: number;
};

/**
 * MADAR SIGNATURE Top Application Bar.
 * Eliminates redundant Home/POS duplicates (already in the Bottom Dock / Side Rail / Sidebar)
 * so BranchSwitcher displays a clear readable branch pill on phones (>= 350px) and tablets.
 */
export function Navbar({
  onMenuPress,
  onNavigate,
  onOpenCommandPalette,
  menuAccessibilityLabel,
  sideChromeWidth = 0,
}: Props) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const tier = getProductLayoutTier(width);
  const tablet = isProductTablet(tier);
  const availableWidth = Math.max(320, width - sideChromeWidth);
  const roomyHeader = availableWidth >= 1040;
  const branchDensity: 'icon' | 'pill' = 'pill';
  const gap = tablet ? HEADER_CHROME.gapTablet : HEADER_CHROME.gapPhone;
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const quickSearchLabel = lang.startsWith('fr')
    ? 'Recherche...'
    : lang.startsWith('en')
      ? 'Quick search...'
      : 'بحث سريع...';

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
          borderBottomColor: c.surfaceHeaderBorder,
        },
      ]}
    >
      <View style={[styles.row, { gap }]}>
        <View style={[styles.startCluster, { gap }]}>
          <HeaderGhostIcon
            label={menuAccessibilityLabel ?? t('header.openMenu')}
            icon={sideChromeWidth > 0 ? 'sidebar' : 'menu'}
            onPress={onMenuPress}
          />
          {tablet && onOpenCommandPalette ? (
            <Pressable
              onPress={onOpenCommandPalette}
              accessibilityRole="button"
              accessibilityLabel={t('header.search')}
              style={({ pressed }) => [
                styles.quickSearchTrigger,
                availableWidth < 860 && styles.quickSearchTriggerCompact,
                {
                  backgroundColor: pressed ? c.surfaceHeaderControlPressed : c.surfaceHeaderControlBg,
                  borderColor: c.surfaceHeaderBorder,
                },
              ]}
            >
              <AppIcon name="search" size={15} color={c.surfaceHeaderMuted} />
              <AppText style={[styles.quickSearchText, { color: c.surfaceHeaderMuted }]} numberOfLines={1}>
                {quickSearchLabel}
              </AppText>
              <View style={[styles.kbdPill, { backgroundColor: c.surfaceNavy, borderColor: c.surfaceHeaderBorder }]}>
                <AppText translate={false} style={[styles.kbdText, { color: c.surfaceHeaderFg }]}>
                  ⌘K
                </AppText>
              </View>
            </Pressable>
          ) : null}
        </View>

        <View style={[styles.endCluster, { gap }]}>
          <View style={[styles.branchWrap, styles.branchWrapPill]}>
            <BranchSwitcher density={branchDensity} />
          </View>

          {tablet ? (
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
                compact={!roomyHeader}
                showLabels={roomyHeader}
                showSeparators={roomyHeader}
                include={{ search: false }}
              />
            </ScrollView>
          ) : (
            <View style={styles.toolsPhoneDirect}>
              <HeaderEndTools
                onNavigate={onNavigate}
                onOpenCommandPalette={onOpenCommandPalette}
                compact
                showLabels={false}
                showSeparators={false}
                include={{
                  search: width >= 375,
                  language: false,
                  theme: false,
                  fullscreen: false,
                }}
              />
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    borderBottomWidth: 1,
    zIndex: 30,
  },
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
  quickSearchTrigger: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs + 2,
    height: 36,
    minWidth: 176,
    maxWidth: 236,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.control,
    borderWidth: 1,
    marginStart: spacing.xxs,
  },
  quickSearchTriggerCompact: {
    minWidth: 136,
    maxWidth: 176,
  },
  quickSearchText: {
    ...textStart,
    flex: 1,
    fontSize: 12,
    fontFamily: fonts.medium,
  },
  kbdPill: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: radius.xs,
    borderWidth: 1,
  },
  kbdText: {
    fontSize: 10,
    fontFamily: fonts.bold,
  },
  endCluster: {
    ...flexRow,
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
    justifyContent: 'flex-end',
  },
  branchWrap: {
    flexGrow: 0,
    flexShrink: 1,
    minWidth: 0,
    zIndex: 2,
  },
  branchWrapIcon: {
    width: HEADER_CHROME.iconOnlySize,
    height: HEADER_CHROME.iconOnlySize,
  },
  branchWrapPill: {
    flexShrink: 1,
    minWidth: 0,
  },
  toolsPhoneDirect: {
    flexGrow: 0,
    flexShrink: 0,
  },
  toolsScroll: {
    flexGrow: 0,
    flexShrink: 1,
    minWidth: 0,
  },
  toolsScrollContent: {
    ...flexRow,
    alignItems: 'center',
    flexGrow: 1,
    justifyContent: 'flex-end',
  },
});
