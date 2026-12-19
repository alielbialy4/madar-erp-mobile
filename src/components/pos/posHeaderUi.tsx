import React, { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppText as Text } from '@/components/ui/AppText';
import { flexRow, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import type { AppColors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useNetworkStore } from '@/store/networkStore';
import { usePosStore } from '@/store/posStore';
import { numberText } from '@/utils/format';

export function posHeaderElevation(c: AppColors) {
  return Platform.select({
    ios: { shadowColor: c.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8 },
    android: { elevation: 2 },
    default: {},
  });
}

export function PosBranchMark({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const c = useColors();
  const dim = size === 'sm' ? 32 : 40;
  const icon = size === 'sm' ? 16 : 20;
  return (
    <View
      style={{
        width: dim,
        height: dim,
        borderRadius: radius.control,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: c.surface,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: c.border,
      }}
    >
      <MaterialIcons name="storefront" size={icon} color={c.text} />
    </View>
  );
}

export function PosOnlineChip({
  compact,
  onPress,
}: {
  compact?: boolean;
  onPress?: () => void;
}) {
  const c = useColors();
  const isOnline = useNetworkStore((s) => s.isOnline);
  const pendingCount = usePosStore((s) => s.pendingOrders.length);
  const styles = useMemo(() => createChipStyles(c), [c]);

  const isPendingSync = isOnline && pendingCount > 0;
  const label = !isOnline
    ? pendingCount > 0
      ? `أوفلاين · ${numberText(pendingCount)}`
      : 'غير متصل'
    : isPendingSync
      ? `متصل · ${numberText(pendingCount)} للمزامنة`
      : 'متصل';

  const toneStyle = !isOnline
    ? styles.chipOffline
    : isPendingSync
      ? styles.chipPendingSync
      : styles.chipOnline;
  const iconColor = !isOnline
    ? c.danger
    : isPendingSync
      ? c.warning
      : c.success;
  const textStyle = !isOnline
    ? styles.chipTextOffline
    : isPendingSync
      ? styles.chipTextPending
      : styles.chipTextOnline;

  const content = (
    <View
      accessibilityRole="text"
      style={[styles.chip, toneStyle, compact && styles.chipCompact]}
    >
      <View style={[styles.dot, { backgroundColor: iconColor }]} />
      <MaterialIcons
        name={!isOnline ? 'wifi-off' : isPendingSync ? 'sync' : 'wifi'}
        size={compact ? 13 : 14}
        color={iconColor}
      />
      <Text style={[styles.chipText, textStyle]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
        {content}
      </Pressable>
    );
  }
  return content;
}

export function PosShiftChip({ active, label }: { active: boolean; label: string }) {
  const c = useColors();
  const styles = useMemo(() => createChipStyles(c), [c]);
  return (
    <View style={[styles.chip, active ? styles.chipShiftOpen : styles.chipShiftClosed]}>
      <MaterialIcons
        name={active ? 'verified' : 'schedule'}
        size={13}
        color={active ? c.success : c.warning}
      />
      <Text
        style={[styles.chipText, active ? styles.chipTextShiftOpen : styles.chipTextShiftClosed]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
}

function createChipStyles(c: AppColors) {
  return StyleSheet.create({
    chip: {
      ...flexRow,
      alignItems: 'center',
      gap: 5,
      height: 30,
      paddingHorizontal: 10,
      borderRadius: radius.pill,
      borderWidth: 1,
      maxWidth: 176,
    },
    chipCompact: { height: 28, paddingHorizontal: 9, gap: 4 },
    chipOnline: {
      backgroundColor: c.softSuccess,
      borderColor: c.softSuccessBorder,
    },
    chipPendingSync: {
      backgroundColor: c.softWarning,
      borderColor: c.softWarningBorder,
    },
    chipOffline: {
      backgroundColor: c.softDanger,
      borderColor: c.softDangerBorder,
    },
    chipShiftOpen: {
      backgroundColor: c.softSuccess,
      borderColor: c.softSuccessBorder,
    },
    chipShiftClosed: {
      backgroundColor: c.softWarning,
      borderColor: c.softWarningBorder,
    },
    dot: { width: 7, height: 7, borderRadius: 3.5 },
    chipText: { fontSize: typography.caption, fontFamily: fonts.bold, fontWeight: '700' },
    chipTextOnline: { color: c.success },
    chipTextPending: { color: c.warning },
    chipTextOffline: { color: c.danger },
    chipTextShiftOpen: { color: c.success },
    chipTextShiftClosed: { color: c.warning },
  });
}

export function usePosHeaderBarStyle() {
  const c = useColors();
  return useMemo(
    () =>
      StyleSheet.create({
        bar: {
          backgroundColor: c.surfaceHeader ?? c.surface,
          borderBottomWidth: 1,
          borderBottomColor: c.borderSubtle,
          paddingHorizontal: spacing.md,
          paddingTop: spacing.sm,
          paddingBottom: spacing.sm,
          gap: spacing.sm,
          ...posHeaderElevation(c),
        },
        title: {
          ...textStart,
          fontSize: typography.caption,
          fontFamily: fonts.bold,
          fontWeight: '700',
          color: c.textCaption,
          letterSpacing: 0.3,
        },
        branchName: {
          ...textStart,
          fontSize: typography.body,
          fontFamily: fonts.extraBold,
          fontWeight: '800',
          color: c.text,
        },
        meta: {
          ...textStart,
          fontSize: typography.tiny,
          fontFamily: fonts.medium,
          color: c.textMuted,
        },
      }),
    [c],
  );
}
