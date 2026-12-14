import React, { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppText } from '@/components/ui/AppText';
import { useColors } from '@/hooks/useColors';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';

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
  onRefresh?: () => void;
  refreshing?: boolean;
  compact?: boolean;
};

export function ModuleHeader({ eyebrow, title, subtitle, stats, actions, onRefresh, refreshing, compact }: Props) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const tier = getProductLayoutTier(width);
  const tablet = isProductTablet(tier);
  const dense = compact || tier === 'compactPhone';
  const styles = useMemo(() => createStyles(c, { tablet, dense }), [c, dense, tablet]);

  const refreshAction = onRefresh ? (
    <Pressable
      onPress={onRefresh}
      disabled={refreshing}
      accessibilityRole="button"
      accessibilityLabel="تحديث البيانات"
      style={({ pressed }) => [styles.refreshCapsule, pressed && styles.pressed, refreshing && styles.disabled]}
    >
      {refreshing ? (
        <ActivityIndicator size="small" color={c.signatureNavy} />
      ) : (
        <MaterialIcons name="refresh" size={16} color={c.signatureNavy} />
      )}
      {!dense ? <AppText style={styles.refreshLabel}>تحديث</AppText> : null}
    </Pressable>
  ) : null;

  return (
    <View style={styles.root}>
      <View style={[styles.topAccentBar, { backgroundColor: c.brandAccent }]} />

      <View style={styles.body}>
        <View style={styles.headingRow}>
          <View style={styles.copy}>
            {eyebrow ? (
              <View style={styles.eyebrowRow}>
                <View style={[styles.eyebrowDot, { backgroundColor: c.brandAccent }]} />
                <AppText style={styles.eyebrow} numberOfLines={1}>{eyebrow}</AppText>
              </View>
            ) : null}
            <AppText style={styles.title} numberOfLines={2}>{title}</AppText>
            {subtitle ? (
              <AppText style={styles.subtitle} numberOfLines={dense ? 2 : 3}>{subtitle}</AppText>
            ) : null}
          </View>
          {refreshAction}
        </View>

        {stats?.length ? (
          <View style={styles.statsGrid}>
            {stats.map((stat, index) => {
              const accent = toneColor(stat.tone);
              return (
                <View key={`${stat.label}-${index}`} style={styles.statTile}>
                  <View style={styles.statValueRow}>
                    <View style={[styles.statDot, { backgroundColor: accent }]} />
                    <AppText
                      style={[styles.statValue, { color: accent }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {stat.value}
                    </AppText>
                  </View>
                  <AppText style={styles.statLabel} numberOfLines={1}>{stat.label}</AppText>
                </View>
              );
            })}
          </View>
        ) : null}

        {actions ? <View style={styles.actionRail}>{actions}</View> : null}
      </View>
    </View>
  );
}

function toneColor(tone: ModuleHeaderStat['tone']): string {
  if (tone === 'success') return '#34D399';
  if (tone === 'warning') return '#FBBF24';
  if (tone === 'danger') return '#F87171';
  return '#FFFFFF';
}

function createStyles(c: ReturnType<typeof useColors>, opts: { tablet: boolean; dense: boolean }) {
  return StyleSheet.create({
    root: {
      borderRadius: radius.xl,
      backgroundColor: c.signatureNavy,
      borderWidth: 1,
      borderColor: c.elevatedNavy,
      overflow: 'hidden',
      marginTop: spacing.xs,
    },
    topAccentBar: {
      height: 3.5,
      width: '100%',
    },
    body: {
      paddingHorizontal: opts.dense ? spacing.md : spacing.lg,
      paddingVertical: opts.dense ? spacing.md : spacing.md + 4,
      gap: opts.dense ? spacing.sm + 2 : spacing.md,
    },
    headingRow: {
      ...flexRow,
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    copy: { flex: 1, minWidth: 0, gap: 4 },
    eyebrowRow: {
      ...flexRow,
      alignItems: 'center',
      gap: 6,
    },
    eyebrowDot: {
      width: 6.5,
      height: 6.5,
      borderRadius: radius.pill,
    },
    eyebrow: {
      ...textStart,
      color: c.iceSilver,
      fontFamily: fonts.bold,
      fontSize: 11,
      letterSpacing: 0.3,
    },
    title: {
      ...textStart,
      color: '#FFFFFF',
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      fontSize: opts.tablet ? 22 : opts.dense ? 18 : 20,
      lineHeight: opts.tablet ? 29 : 26,
    },
    subtitle: {
      ...textStart,
      color: c.iceSilver,
      fontFamily: fonts.regular,
      fontSize: typography.small,
      lineHeight: 19,
      opacity: 0.88,
    },
    statsGrid: {
      ...flexRow,
      flexWrap: 'wrap',
      gap: spacing.xs + 2,
    },
    statTile: {
      flex: 1,
      minWidth: opts.dense ? 110 : 128,
      borderRadius: radius.md,
      backgroundColor: 'rgba(255, 255, 255, 0.08)',
      borderWidth: 1,
      borderColor: 'rgba(214, 226, 245, 0.16)',
      paddingHorizontal: spacing.sm + 4,
      paddingVertical: spacing.xs + 4,
      gap: 2,
    },
    statValueRow: {
      ...flexRow,
      alignItems: 'center',
      gap: 6,
    },
    statDot: {
      width: 6,
      height: 6,
      borderRadius: radius.pill,
      flexShrink: 0,
    },
    statValue: {
      ...textLtr,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      fontSize: opts.dense ? 16 : 18,
      lineHeight: 22,
      fontVariant: ['tabular-nums'],
    },
    statLabel: {
      ...textStart,
      color: c.iceSilver,
      fontFamily: fonts.medium,
      fontSize: 11.5,
      lineHeight: 16,
      opacity: 0.9,
    },
    actionRail: {
      ...flexRow,
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: spacing.sm,
      paddingTop: spacing.xs + 2,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: 'rgba(214, 226, 245, 0.14)',
    },
    refreshCapsule: {
      ...flexRow,
      height: 32,
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 11,
      borderRadius: radius.pill,
      backgroundColor: '#FFFFFF',
      flexShrink: 0,
      shadowColor: '#000000',
      shadowOpacity: 0.14,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 2 },
      elevation: 2,
    },
    refreshLabel: {
      color: c.signatureNavy,
      fontFamily: fonts.bold,
      fontSize: 11.5,
    },
    pressed: { opacity: 0.8 },
    disabled: { opacity: 0.55 },
  });
}
