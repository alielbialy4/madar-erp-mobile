import React from 'react';
import { View, ViewStyle, StyleSheet, useWindowDimensions } from 'react-native';
import { AppScreen } from './AppScreen';
import { ModuleHero, type ModuleHeroStat } from './ModuleHero';
import { ListLayoutInsetProvider } from './listLayoutContext';
import { AppSearchField } from '@/components/ui/AppSearchField';
import { AppButton } from '@/components/ui/AppButton';
import { AppFAB } from '@/components/ui/AppFAB';
import { elevation } from '@/constants/elevation';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import { useOptionalGoBack } from '@/hooks/useOptionalGoBack';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';

type Props = {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  hero?: {
    eyebrow?: string;
    title?: string;
    subtitle?: string;
    stats?: ModuleHeroStat[];
    actions?: React.ReactNode;
    compact?: boolean;
  };
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  filters?: React.ReactNode;
  commandsInlineOnPhone?: boolean;
  headerRight?: React.ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  fab?: { onPress: () => void; icon?: React.ComponentProps<typeof AppFAB>['icon']; label?: string };
  contentStyle?: ViewStyle;
  noHeader?: boolean;
  onBack?: () => void;
};

export function ListScreenLayout({
  title,
  subtitle,
  children,
  hero,
  searchValue,
  onSearchChange,
  searchPlaceholder,
  filters,
  commandsInlineOnPhone = false,
  headerRight,
  onRefresh,
  refreshing,
  fab,
  contentStyle,
  noHeader,
  onBack,
}: Props) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const tablet = isProductTablet(getProductLayoutTier(width));
  const defaultBack = useOptionalGoBack();
  const resolvedBack = onBack ?? defaultBack;
  const hasSearch = onSearchChange != null && searchValue != null;
  const hasCommands = hasSearch || Boolean(filters);
  const horizontalGutter = tablet ? spacing.xxl : spacing.lg;
  const promoteFabToHeader = Boolean(fab && tablet && !hero?.actions && !headerRight);

  /**
   * Eliminate double headers: render ONE unified Web-matched PageHeader (ModuleHero) inside the centered
   * 1280px frame instead of stacking AppScreen's AppHeader on top of ModuleHero.
   */
  const showUnifiedHeader = Boolean(hero) || !noHeader;
  const resolvedHeroActions =
    hero?.actions ??
    (promoteFabToHeader && fab ? (
      <AppButton title={fab.label ?? 'إضافة'} leftIcon={fab.icon ?? 'add'} size="sm" onPress={fab.onPress} />
    ) : undefined);

  return (
    <AppScreen
      title={title}
      subtitle={subtitle}
      scroll={false}
      noHeader
      onRefresh={onRefresh}
      refreshing={refreshing}
      contentStyle={{ padding: 0, gap: spacing.sm, ...(contentStyle ?? {}) }}
    >
      <View style={styles.root}>
        {showUnifiedHeader ? (
          <View style={[styles.frameInset, { paddingHorizontal: horizontalGutter }]}>
            <ModuleHero
              eyebrow={hero?.eyebrow}
              title={hero?.title ?? title}
              subtitle={hero?.subtitle ?? subtitle}
              stats={hero?.stats}
              actions={resolvedHeroActions}
              headerRight={headerRight}
              onBack={resolvedBack}
              compact={hero?.compact}
              onRefresh={onRefresh}
              refreshing={refreshing}
            />
          </View>
        ) : null}

        {hasCommands ? (
          <View style={[styles.frameInset, { paddingHorizontal: horizontalGutter }]}>
            <View
              style={[
                styles.commandCard,
                tablet && commandsInlineOnPhone && hasSearch && Boolean(filters) && styles.commandCardInline,
                { backgroundColor: c.surface, borderColor: c.borderSubtle },
                elevation(c, 'sm'),
              ]}
            >
              {hasSearch ? (
                <View
                  style={[
                    styles.searchSlot,
                    tablet && commandsInlineOnPhone && Boolean(filters) && styles.searchSlotInline,
                  ]}
                >
                  <AppSearchField
                    compact
                    value={searchValue}
                    onChangeText={onSearchChange}
                    placeholder={searchPlaceholder}
                  />
                </View>
              ) : null}
              {filters ? (
                <View
                  style={[
                    styles.filtersSlot,
                    tablet && commandsInlineOnPhone && hasSearch && styles.filtersSlotInline,
                  ]}
                >
                  {filters}
                </View>
              ) : null}
            </View>
          </View>
        ) : null}

        <View style={[styles.content, styles.frameInset, { paddingHorizontal: horizontalGutter }]}>
          <ListLayoutInsetProvider value>{children}</ListLayoutInsetProvider>
        </View>
      </View>
      {fab && !tablet && !hero?.actions ? (
        <AppFAB onPress={fab.onPress} icon={fab.icon} accessibilityLabel={fab.label ?? 'إضافة'} />
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    gap: spacing.md,
    paddingTop: spacing.md,
  },
  frameInset: {
    width: '100%',
    maxWidth: 1280,
    alignSelf: 'center',
  },
  commandCard: {
    gap: spacing.sm + 2,
    padding: spacing.md,
    borderRadius: radius.card,
    borderWidth: 1,
    zIndex: 2,
  },
  commandCardTablet: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    flexWrap: 'wrap',
  },
  searchSlot: {
    width: '100%',
    minWidth: 0,
    flexGrow: 0,
    flexShrink: 0,
  },
  searchSlotTablet: {
    width: 'auto',
    flex: 1,
    minWidth: 220,
  },
  filtersSlot: {
    width: '100%',
    gap: spacing.sm,
    flexGrow: 0,
    flexShrink: 0,
  },
  filtersSlotTablet: {
    width: 'auto',
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 260,
  },
  commandCardInline: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  searchSlotInline: {
    width: 'auto',
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 240,
    minWidth: 200,
  },
  filtersSlotInline: {
    width: 'auto',
    flexShrink: 1,
    maxWidth: '100%',
  },
  content: {
    flex: 1,
    minHeight: 0,
  },
});
