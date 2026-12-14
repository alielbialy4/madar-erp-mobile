import React, { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { useColors } from '@/hooks/useColors';
import { SurfaceProvider } from '@/providers/SurfaceContext';
import { elevation } from '@/constants/elevation';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';
import { backArrowIcon } from '@/utils/rtl';

export type ModuleHeaderStat = {
  label: string;
  value: string | number;
  tone?: 'default' | 'success' | 'warning' | 'danger';
};

type Props = {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  stats?: ModuleHeaderStat[];
  actions?: React.ReactNode;
  headerRight?: React.ReactNode;
  onBack?: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  compact?: boolean;
};

export function ModuleHeader({
  eyebrow,
  title,
  subtitle,
  stats,
  actions,
  headerRight,
  onBack,
  onRefresh,
  refreshing,
  compact,
}: Props) {
  const c = useColors();
  const { i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const tier = getProductLayoutTier(width);
  const tablet = isProductTablet(tier);
  const inlineHeaderActions = width >= 1180;
  const dense = compact || tier === 'compactPhone';
  const styles = useMemo(() => createStyles(c, { tablet, dense }), [c, dense, tablet]);
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const refreshText = lang.startsWith('fr') ? 'Actualiser' : lang.startsWith('en') ? 'Refresh' : 'تحديث';
  const backText = lang.startsWith('fr') ? 'Retour' : lang.startsWith('en') ? 'Back' : 'رجوع';

  const refreshAction = onRefresh ? (
    <Pressable
      onPress={onRefresh}
      disabled={refreshing}
      accessibilityRole="button"
      accessibilityLabel={refreshText}
      style={({ pressed }) => [
        styles.refreshAction,
        {
          backgroundColor: pressed ? c.surfaceHover : c.surfaceSecondary,
          borderColor: c.border,
        },
        refreshing && styles.disabled,
      ]}
    >
      {refreshing ? (
        <ActivityIndicator size="small" color={c.accent} />
      ) : (
        <AppIcon name="refresh" size={16} color={c.textSecondary} />
      )}
      {tablet ? <AppText style={[styles.refreshLabel, { color: c.text }]}>{refreshText}</AppText> : null}
    </Pressable>
  ) : null;

  return (
    <SurfaceProvider tier="light">
      <View
        style={[
          styles.root,
          {
            backgroundColor: c.surface,
            borderColor: c.borderSubtle,
          },
          elevation(c, 'sm'),
        ]}
      >
        <View style={styles.headingRow}>
          <View style={styles.titleCluster}>
            {onBack ? (
              <Pressable
                onPress={onBack}
                accessibilityRole="button"
                accessibilityLabel={backText}
                style={({ pressed }) => [
                  styles.backBtn,
                  {
                    backgroundColor: pressed ? c.surfaceHover : c.surfaceSecondary,
                    borderColor: c.border,
                  },
                ]}
              >
                <AppIcon name={backArrowIcon()} size={18} color={c.text} />
              </Pressable>
            ) : null}
            <View style={styles.copy}>
              {eyebrow ? (
                <AppText style={[styles.eyebrow, { color: c.accent }]}>{eyebrow}</AppText>
              ) : null}
              <AppText style={[styles.title, { color: c.text }]} numberOfLines={2}>
                {title}
              </AppText>
              {subtitle ? (
                <AppText style={[styles.subtitle, { color: c.textMuted }]} numberOfLines={3}>
                  {subtitle}
                </AppText>
              ) : null}
            </View>
          </View>

          <View style={styles.rightCluster}>
            {inlineHeaderActions && actions ? <View style={styles.inlineActions}>{actions}</View> : null}
            {headerRight}
            {refreshAction}
          </View>
        </View>

        {!inlineHeaderActions && actions ? <View style={styles.actionRail}>{actions}</View> : null}

        {stats?.length ? (() => {
          const twoColStats = !tablet && stats.length >= 4;
          const renderStatCell = (stat: ModuleHeaderStat, index: number) => (
            <View
              key={`${stat.label}-${index}`}
              style={[
                styles.stat,
                stats.length === 1 && styles.statSingle,
                twoColStats && styles.statTwoCol,
              ]}
            >
              <AppText style={[styles.statLabel, { color: c.textMuted }]} numberOfLines={2}>
                {stat.label}
              </AppText>
              <AppText
                numeric
                style={[styles.statValue, { color: toneColor(c, stat.tone) }]}
                numberOfLines={1}
              >
                {stat.value}
              </AppText>
            </View>
          );

          if (twoColStats) {
            const rows: ModuleHeaderStat[][] = [];
            for (let i = 0; i < stats.length; i += 2) {
              rows.push(stats.slice(i, i + 2));
            }
            return (
              <View
                style={[
                  styles.summaryRail,
                  styles.summaryRailStacked,
                  { backgroundColor: c.surface, borderColor: c.borderSubtle },
                ]}
              >
                {rows.map((pair, rowIdx) => (
                  <React.Fragment key={`stat-row-${rowIdx}`}>
                    {rowIdx > 0 ? (
                      <View style={[styles.statHDivider, { backgroundColor: c.borderSubtle }]} />
                    ) : null}
                    <View style={styles.statGridRow}>
                      {renderStatCell(pair[0], rowIdx * 2)}
                      {pair[1] ? (
                        <>
                          <View style={[styles.statVDivider, { backgroundColor: c.borderSubtle }]} />
                          {renderStatCell(pair[1], rowIdx * 2 + 1)}
                        </>
                      ) : (
                        <View style={[styles.stat, styles.statTwoCol]} />
                      )}
                    </View>
                  </React.Fragment>
                ))}
              </View>
            );
          }

          return (
            <View
              style={[
                styles.summaryRail,
                {
                  backgroundColor: c.surface,
                  borderColor: c.borderSubtle,
                },
                stats.length === 1 && styles.summaryRailSingle,
              ]}
            >
              {stats.map((stat, index) => (
                <React.Fragment key={`${stat.label}-${index}`}>
                  {index > 0 ? <View style={[styles.statVDivider, { backgroundColor: c.border }]} /> : null}
                  {renderStatCell(stat, index)}
                </React.Fragment>
              ))}
            </View>
          );
        })() : null}
      </View>
    </SurfaceProvider>
  );
}

function toneColor(c: ReturnType<typeof useColors>, tone: ModuleHeaderStat['tone']): string {
  if (tone === 'success') return c.success;
  if (tone === 'warning') return c.warning;
  if (tone === 'danger') return c.danger;
  return c.text;
}

function createStyles(c: ReturnType<typeof useColors>, opts: { tablet: boolean; dense: boolean }) {
  return StyleSheet.create({
    root: {
      gap: spacing.md,
      paddingHorizontal: opts.tablet ? spacing.xl : spacing.md,
      paddingVertical: opts.tablet ? spacing.lg : spacing.md,
      borderRadius: radius.card,
      borderWidth: 1,
    },
    headingRow: {
      ...flexRow,
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: opts.tablet ? spacing.md : spacing.sm,
      rowGap: spacing.sm,
    },
    titleCluster: {
      ...flexRow,
      flex: 1,
      minWidth: opts.tablet ? 220 : 185,
      alignItems: 'center',
      gap: opts.tablet ? spacing.md : spacing.sm,
    },
    backBtn: {
      width: 36,
      height: 36,
      borderRadius: radius.button,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    copy: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    eyebrow: {
      ...textStart,
      color: c.accent,
      fontFamily: fonts.bold,
      fontSize: 11,
      letterSpacing: 0.5,
      textTransform: 'uppercase',
    },
    title: {
      ...textStart,
      color: c.text,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      fontSize: opts.tablet ? 23 : 20,
      lineHeight: opts.tablet ? 29 : 26,
    },
    subtitle: {
      ...textStart,
      color: c.textMuted,
      fontFamily: fonts.regular,
      fontSize: typography.small,
      lineHeight: 19,
    },
    rightCluster: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
      flexShrink: 0,
    },
    inlineActions: {
      ...flexRow,
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    summaryRail: {
      ...flexRow,
      flexWrap: 'wrap',
      minHeight: 60,
      alignItems: 'stretch',
      borderRadius: radius.card,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      paddingVertical: spacing.sm + 2,
      paddingHorizontal: spacing.xs,
      rowGap: spacing.xs,
    },
    summaryRailStacked: {
      flexDirection: 'column',
      flexWrap: 'nowrap',
      paddingVertical: spacing.xs,
      paddingHorizontal: spacing.xs,
      rowGap: 0,
    },
    summaryRailSingle: {
      alignSelf: 'flex-start',
      minHeight: 40,
      paddingVertical: spacing.xs + 2,
      paddingHorizontal: spacing.md,
      borderRadius: radius.lg,
    },
    stat: {
      flex: 1,
      minWidth: opts.tablet ? 120 : 96,
      justifyContent: 'center',
      gap: 2,
      paddingHorizontal: opts.tablet ? spacing.md : spacing.sm,
    },
    statTwoCol: {
      flex: 1,
      minWidth: 0,
      paddingVertical: spacing.xs + 2,
    },
    statGridRow: {
      ...flexRow,
      alignItems: 'stretch',
      width: '100%',
    },
    statSingle: {
      flexGrow: 0,
      flexShrink: 0,
      flexBasis: 'auto',
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.sm,
    },
    statLabel: {
      ...textStart,
      color: c.textMuted,
      fontFamily: fonts.bold,
      fontSize: 11.5,
      lineHeight: 15,
    },
    statValue: {
      ...textStart,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      fontSize: opts.tablet ? 18 : 16,
      lineHeight: 22,
    },
    statVDivider: {
      width: 1,
      alignSelf: 'stretch',
      marginVertical: 4,
    },
    statHDivider: {
      height: 1,
      width: '100%',
    },
    actionRail: {
      ...flexRow,
      alignItems: 'center',
      flexWrap: 'wrap',
      width: '100%',
      minWidth: 0,
      gap: spacing.sm,
    },
    refreshAction: {
      ...flexRow,
      minHeight: 38,
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      borderRadius: radius.button,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
    },
    refreshLabel: {
      color: c.text,
      fontFamily: fonts.bold,
      fontSize: typography.controlLabel,
    },
    pressed: {
      backgroundColor: c.surfaceMuted,
    },
    disabled: {
      opacity: 0.55,
    },
  });
}
