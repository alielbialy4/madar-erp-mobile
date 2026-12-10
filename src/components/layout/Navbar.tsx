import React from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { BranchSwitcher } from '@/components/layout/BranchSwitcher';
import { HeaderEndTools, HeaderGhostIcon } from '@/components/layout/header';
import { AppText } from '@/components/ui/AppText';
import { useColors } from '@/hooks/useColors';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { HEADER_CHROME } from '@/constants/headerChrome';
import { SIDEBAR_WIDTH } from '@/constants/sidebarLayout';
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
  const { t, i18n } = useTranslation();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const tier = getProductLayoutTier(width);
  const tablet = isProductTablet(tier);
  /** Account for the persistent 264px sidebar when width >= 900 so end tools never clip at 1024-1280px. */
  const availableWidth = width >= 900 ? width - SIDEBAR_WIDTH : width;
  const roomyHeader = availableWidth >= 1160;
  const compact = tier === 'compactPhone' || tier === 'phone';
  const branchDensity = compact ? 'icon' : 'pill';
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
          borderBottomColor: c.border,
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
          {tablet && onOpenCommandPalette ? (
            <Pressable
              onPress={onOpenCommandPalette}
              accessibilityRole="button"
              accessibilityLabel={t('header.search')}
              style={({ pressed }) => [
                styles.quickSearchTrigger,
                availableWidth < 900 && styles.quickSearchTriggerCompact,
                {
                  backgroundColor: pressed ? c.surfaceHover : c.surfaceMuted,
                  borderColor: c.border,
                },
              ]}
            >
              <MaterialIcons name="search" size={16} color={c.textMuted} />
              <AppText style={[styles.quickSearchText, { color: c.textMuted }]} numberOfLines={1}>
                {quickSearchLabel}
              </AppText>
              <View style={[styles.kbdPill, { backgroundColor: c.surface, borderColor: c.border }]}>
                <AppText translate={false} style={[styles.kbdText, { color: c.textCaption }]}>
                  ⌘K
                </AppText>
              </View>
            </Pressable>
          ) : null}
        </View>

        <View style={[styles.endCluster, { gap }]}>
          <View
            style={[
              styles.branchWrap,
              branchDensity === 'icon' ? styles.branchWrapIcon : styles.branchWrapPill,
            ]}
          >
            <BranchSwitcher density={branchDensity} />
          </View>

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
              include={
                tablet
                  ? { search: false }
                  : {
                      language: false,
                      theme: false,
                      fullscreen: false,
                    }
              }
            />
          </ScrollView>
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
    minWidth: 156,
    maxWidth: 210,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.button,
    borderWidth: 1,
    marginStart: spacing.xxs,
  },
  quickSearchTriggerCompact: {
    minWidth: 132,
    maxWidth: 168,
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
  },
  toolsScrollContent: {
    ...flexRow,
    alignItems: 'center',
    flexGrow: 1,
    justifyContent: 'flex-end',
  },
});
