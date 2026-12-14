import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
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
  scopeBadges,
  lastUpdatedLabel,
  isLoading,
  onRefresh,
  quickActions,
}: Props) {
  const c = useColors();

  return (
    <View style={[styles.wrapper, { backgroundColor: c.signatureNavy }]}>
      {/* Top Minimalist Header Row (Behance / Pancake style) */}
      <View style={styles.topRow}>
        {/* Brand / Dashboard Identity */}
        <View style={styles.brandCluster}>
          <View
            style={[
              styles.brandCircle,
              {
                backgroundColor: c.brandAccent,
                borderColor: 'rgba(255,255,255,0.22)',
              },
            ]}
          >
            <MaterialIcons name="insights" size={18} color="#FFFFFF" />
          </View>
          <View style={styles.titleCol}>
            <AppText style={styles.title} numberOfLines={1}>
              {title}
            </AppText>
            {eyebrow ? (
              <AppText style={[styles.eyebrow, { color: c.iceSilver }]} numberOfLines={1}>
                {eyebrow}
              </AppText>
            ) : null}
          </View>
        </View>

        {/* Floating White Pill Capsule for Controls */}
        <View style={styles.whiteCapsule}>
          <View style={styles.capsuleTime}>
            <MaterialIcons name="schedule" size={14} color={c.signatureNavy} />
            <AppText style={[styles.capsuleTimeText, { color: c.signatureNavy }]}>
              {lastUpdatedLabel}
            </AppText>
          </View>
          <View style={[styles.capsuleDivider, { backgroundColor: c.border }]} />
          <Pressable
            onPress={onRefresh}
            disabled={isLoading}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="تحديث"
            style={({ pressed }) => [
              styles.capsuleIconBtn,
              {
                backgroundColor: pressed ? c.surfaceMuted : 'transparent',
                opacity: isLoading ? 0.45 : 1,
              },
            ]}
          >
            <MaterialIcons name="refresh" size={16} color={c.signatureNavy} />
          </Pressable>
        </View>
      </View>

      {/* Optional Scope Pills inside Navy Header */}
      {scopeBadges ? <View style={styles.badgesRow}>{scopeBadges}</View> : null}

      {/* Optional Quick Actions */}
      {quickActions ? <View style={styles.quickActionsRow}>{quickActions}</View> : null}

      {/* Curved White Sheet Lip transitioning into Dashboard Content */}
      <View style={[styles.sheetLip, { backgroundColor: c.background }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginHorizontal: -spacing.lg,
    marginTop: -spacing.sm,
    paddingTop: spacing.xl + 4,
    gap: spacing.md,
  },
  topRow: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  brandCluster: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm + 2,
    flex: 1,
    minWidth: 180,
  },
  brandCircle: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  titleCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  title: {
    color: '#FFFFFF',
    fontFamily: fonts.extraBold,
    fontSize: 17,
    lineHeight: 22,
    ...textStart,
  },
  eyebrow: {
    fontFamily: fonts.medium,
    fontSize: 11.5,
    lineHeight: 16,
    opacity: 0.88,
    ...textStart,
  },
  whiteCapsule: {
    ...flexRow,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: radius.pill,
    height: 32,
    paddingHorizontal: 11,
    gap: 8,
    flexShrink: 0,
    shadowColor: '#000000',
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  capsuleTime: {
    ...flexRow,
    alignItems: 'center',
    gap: 4,
  },
  capsuleTimeText: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
  },
  capsuleDivider: {
    width: 1,
    height: 14,
  },
  capsuleIconBtn: {
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgesRow: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.lg,
  },
  quickActionsRow: {
    width: '100%',
    paddingHorizontal: spacing.lg,
  },
  sheetLip: {
    height: 20,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    marginTop: spacing.sm + 4,
    marginBottom: -spacing.md,
  },
});
