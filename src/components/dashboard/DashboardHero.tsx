import React from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppText } from '@/components/ui/AppText';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { flexRow, textStart } from '@/constants/layout';

type Props = {
  eyebrow?: string;
  title: string;
  subtitle: string;
  scopeBadges?: React.ReactNode;
  lastUpdatedLabel: string;
  isLoading?: boolean;
  onRefresh: () => void;
  quickActions?: React.ReactNode;
};

export function DashboardHero({
  eyebrow,
  title,
  subtitle,
  scopeBadges,
  lastUpdatedLabel,
  isLoading,
  onRefresh,
  quickActions,
}: Props) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const isWide = width >= 720;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: c.signatureNavy,
          borderColor: c.elevatedNavy,
        },
      ]}
    >
      {/* Signature Orange top editorial accent bar */}
      <View style={[styles.topAccentBar, { backgroundColor: c.brandAccent }]} />

      <View style={styles.body}>
        <View style={[styles.headerRow, isWide && styles.headerRowWide]}>
          {/* Title & Context Block */}
          <View style={styles.titleBlock}>
            <View style={styles.eyebrowRow}>
              <View style={[styles.liveDot, { backgroundColor: c.brandAccent }]} />
              <AppText style={[styles.eyebrow, { color: c.iceSilver }]}>
                {eyebrow ?? 'مركز القيادة التنفيذي'}
              </AppText>
            </View>
            <AppText style={styles.title} numberOfLines={2}>
              {title}
            </AppText>
            {subtitle ? (
              <AppText style={[styles.subtitle, { color: c.iceSilver }]} numberOfLines={2}>
                {subtitle}
              </AppText>
            ) : null}
          </View>

          {/* Meta & Refresh Cluster */}
          <View style={[styles.controlsBlock, isWide && styles.controlsBlockWide]}>
            <View style={[styles.metaChip, { backgroundColor: c.elevatedNavy }]}>
              <MaterialIcons name="schedule" size={13} color={c.iceSilver} />
              <AppText style={[styles.metaText, { color: c.iceSilver }]}>
                {`آخر تحديث ${lastUpdatedLabel}`}
              </AppText>
            </View>
            <Pressable
              onPress={onRefresh}
              disabled={isLoading}
              accessibilityRole="button"
              accessibilityLabel="تحديث"
              style={({ pressed }) => [
                styles.refreshBtn,
                {
                  backgroundColor: c.brandAccent,
                  opacity: isLoading ? 0.65 : pressed ? 0.85 : 1,
                },
              ]}
            >
              <MaterialIcons name="refresh" size={15} color="#FFFFFF" />
              <AppText style={styles.refreshBtnText}>
                {isLoading ? 'جاري التحديث...' : 'تحديث'}
              </AppText>
            </Pressable>
          </View>
        </View>

        {/* Scope Pills Row */}
        {scopeBadges ? (
          <View style={[styles.badgesWrap, { borderTopColor: 'rgba(214,226,245,0.14)' }]}>
            {scopeBadges}
          </View>
        ) : null}

        {/* Optional Quick Actions */}
        {quickActions ? (
          <View style={[styles.quickActionsWrap, { borderTopColor: 'rgba(214,226,245,0.14)' }]}>
            {quickActions}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
    marginTop: spacing.xs,
  },
  topAccentBar: {
    height: 3.5,
    width: '100%',
  },
  body: {
    padding: spacing.md + 2,
    gap: spacing.sm + 4,
  },
  headerRow: {
    gap: spacing.sm + 4,
  },
  headerRowWide: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleBlock: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  eyebrowRow: {
    ...flexRow,
    alignItems: 'center',
    gap: 6,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: radius.pill,
  },
  eyebrow: {
    fontFamily: fonts.bold,
    fontSize: 11,
    letterSpacing: 0.2,
    ...textStart,
  },
  title: {
    color: '#FFFFFF',
    fontFamily: fonts.extraBold,
    fontSize: 21,
    lineHeight: 28,
    ...textStart,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    opacity: 0.9,
    ...textStart,
  },
  controlsBlock: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
  controlsBlockWide: {
    justifyContent: 'flex-end',
    flexShrink: 0,
  },
  metaChip: {
    ...flexRow,
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  metaText: {
    fontFamily: fonts.medium,
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
  },
  refreshBtn: {
    ...flexRow,
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: radius.pill,
  },
  refreshBtnText: {
    color: '#FFFFFF',
    fontFamily: fonts.bold,
    fontSize: 12,
  },
  badgesWrap: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  quickActionsWrap: {
    width: '100%',
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
