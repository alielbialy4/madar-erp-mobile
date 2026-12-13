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
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const tier = getProductLayoutTier(width);
  const tablet = width >= 900;
  const wideTablet = width >= 1160;
  const compact = tier === 'compactPhone' || tier === 'phone' || tier === 'largePhone';
  /** Narrow phones: icon. Tablets / large phones: pill (must not shrink into sync). */
  const branchDensity = compact ? 'icon' : 'pill';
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
          ) : (
            <>
              <HeaderGhostIcon
                label={t('Home')}
                icon="home"
                selected={activeTab === 'DashboardTab'}
                onPress={() => onNavigate({ kind: 'tab', tab: 'DashboardTab' })}
              />
              <HeaderGhostIcon
                label={t('POS title')}
                icon="point-of-sale"
                selected={activeTab === 'POSTab'}
                onPress={() => onNavigate({ kind: 'tab', tab: 'POSTab' })}
              />
            </>
          )}
        </View>

        <View style={[styles.endCluster, { gap }]}>
          {/* shrink-0: branch must never collapse into the status/sync chip */}
          <View
            style={[
              styles.branchWrap,
              branchDensity === 'icon' ? styles.branchWrapIcon : styles.branchWrapPill,
            ]}
          >
            <BranchSwitcher density={branchDensity} />
          </View>

          {/* Scroll when tools don't fit — prevents overlap onto the branch control */}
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
              compact={tier !== 'largeTablet'}
              showLabels={width >= 1120}
              showSeparators={tier === 'largeTablet'}
              include={
                tablet
                  ? undefined
                  : {
                      search: width >= 360,
                      language: false,
                      theme: false,
                      fullscreen: false,
                    }
              }
            />
          </ScrollView>

          {tablet ? (
            <Pressable
              onPress={() => onNavigate({ kind: 'tab', tab: 'POSTab' })}
              accessibilityRole="button"
              accessibilityLabel="فتح نقطة البيع"
              style={({ pressed }) => [
                styles.posCta,
                { backgroundColor: pressed ? c.primaryPressed : c.primary },
              ]}
            >
              <AppIcon name="point-of-sale" size={16} color={c.onPrimary} weight="fill" />
              <AppText style={[styles.posCtaText, { color: c.onPrimary }]} numberOfLines={1}>
                نقطة البيع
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
  toolsScroll: {
    flexGrow: 0,
    flexShrink: 1,
    minWidth: 0,
    overflow: 'hidden',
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
