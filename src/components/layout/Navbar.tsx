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
import { getProductLayoutTier } from '@/constants/productLayout';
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
  const { width: windowWidth } = useWindowDimensions();
  const [navWidth, setNavWidth] = React.useState<number | null>(null);
  const effectiveWidth = navWidth ?? windowWidth;
  const tablet = windowWidth >= 900;
  const tier = getProductLayoutTier(effectiveWidth);
  const wideTablet = tablet && effectiveWidth >= 1120;
  /** Keep selected branch name visible down to 340px; collapse to icon only on ultra-narrow viewports. */
  const branchDensity = effectiveWidth < 340 ? 'icon' : 'pill';
  const branchPill = effectiveWidth >= 600;
  const showHeaderShortcutIcons = !tablet && effectiveWidth >= 460;
  const gap = tablet ? HEADER_CHROME.gapTablet : HEADER_CHROME.gapPhone;
  const compactBranchMax =
    effectiveWidth < 860 ? 156 : effectiveWidth < 1040 ? 185 : HEADER_CHROME.pillMaxWidth;

  return (
    <View
      onLayout={(e) => {
        const nextWidth = Math.round(e.nativeEvent.layout.width);
        if (nextWidth > 0 && nextWidth !== navWidth) {
          setNavWidth(nextWidth);
        }
      }}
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
          {tablet && wideTablet && onOpenCommandPalette ? (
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
          ) : !tablet && showHeaderShortcutIcons ? (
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
          {/* shrink-0 on comfortable tablet widths; bounded cleanly inside narrow split sidebars */}
          <View
            style={[
              styles.branchWrap,
              branchDensity === 'icon'
                ? styles.branchWrapIcon
                : branchPill
                  ? [
                      styles.branchWrapPill,
                      effectiveWidth < 1040 && { maxWidth: compactBranchMax, flexShrink: 1 },
                    ]
                  : styles.branchWrapPhonePill,
            ]}
          >
            <BranchSwitcher
              density={branchDensity}
              availableWidth={effectiveWidth}
              maxPillWidth={branchPill ? compactBranchMax : undefined}
            />
          </View>

          {/* Scroll only when tools genuinely overflow — start-aligned content prevents backward overlap in RTL */}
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
              compact={effectiveWidth < 460}
              showLabels={effectiveWidth >= 1400}
              showSeparators={tier === 'largeTablet'}
              include={
                tablet
                  ? {
                      user: false,
                      search: !wideTablet,
                    }
                  : {
                      search: effectiveWidth >= 540,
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
            showLabels={effectiveWidth >= 1400}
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
    overflow: 'hidden',
  },
  toolsScrollContent: {
    ...flexRow,
    alignItems: 'center',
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
