import React, { useMemo } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText as Text } from '@/components/ui/AppText';
import { flexRow, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import type { AppColors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useNetworkStore } from '@/store/networkStore';

export function posHeaderElevation(c: AppColors) {
  return Platform.select({
    ios: { shadowColor: c.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8 },
    android: { elevation: 3 },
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
        backgroundColor: c.surfaceHeaderControlBg,
        borderWidth: 1,
        borderColor: c.surfaceHeaderBorder,
      }}
    >
      <AppIcon name="storefront" size={icon} color={c.surfaceHeaderFg} />
    </View>
  );
}

export function PosOnlineChip({ compact }: { compact?: boolean }) {
  const c = useColors();
  const isOnline = useNetworkStore((s) => s.isOnline);
  const styles = useMemo(() => createChipStyles(c), [c]);
  return (
    <View style={[styles.chip, isOnline ? styles.chipOnline : styles.chipOffline, compact && styles.chipCompact]}>
      <View style={[styles.dot, { backgroundColor: isOnline ? c.onDarkSuccess : c.onDarkDanger }]} />
      <Text style={[styles.chipText, isOnline ? styles.chipTextOnline : styles.chipTextOffline]}>
        {isOnline ? 'متصل' : 'غير متصل'}
      </Text>
    </View>
  );
}

export function PosShiftChip({ active, label }: { active: boolean; label: string }) {
  const c = useColors();
  const styles = useMemo(() => createChipStyles(c), [c]);
  return (
    <View style={[styles.chip, active ? styles.chipShiftOpen : styles.chipShiftClosed]}>
      <AppIcon
        name={active ? 'check-circle' : 'schedule'}
        size={13}
        color={active ? c.onDarkSuccess : c.onDarkWarning}
        weight="fill"
      />
      <Text style={[styles.chipText, active ? styles.chipTextShiftOpen : styles.chipTextShiftClosed]} numberOfLines={1}>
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
      paddingHorizontal: spacing.sm,
      paddingVertical: 4,
      borderRadius: radius.pill,
      borderWidth: 1,
      backgroundColor: c.surfaceHeaderControlBg,
      maxWidth: 150,
    },
    chipCompact: { paddingHorizontal: spacing.sm, paddingVertical: 4 },
    chipOnline: { borderColor: c.onDarkSoftSuccessBorder, backgroundColor: c.onDarkSoftSuccess },
    chipOffline: { borderColor: c.onDarkSoftDangerBorder, backgroundColor: c.onDarkSoftDanger },
    chipShiftOpen: { borderColor: c.onDarkSoftSuccessBorder, backgroundColor: c.onDarkSoftSuccess },
    chipShiftClosed: { borderColor: c.onDarkSoftWarningBorder, backgroundColor: c.onDarkSoftWarning },
    dot: { width: 6, height: 6, borderRadius: 3 },
    chipText: { fontSize: typography.tiny, fontFamily: fonts.bold, fontWeight: '700' },
    chipTextOnline: { color: c.onDarkSoftSuccessFg },
    chipTextOffline: { color: c.onDarkSoftDangerFg },
    chipTextShiftOpen: { color: c.onDarkSoftSuccessFg },
    chipTextShiftClosed: { color: c.onDarkSoftWarningFg },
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
          borderBottomColor: c.surfaceHeaderBorder,
          paddingHorizontal: spacing.md,
          paddingTop: spacing.sm + 2,
          paddingBottom: spacing.md,
          gap: spacing.sm,
          ...posHeaderElevation(c),
        },
        title: {
          ...textStart,
          fontSize: typography.caption,
          fontFamily: fonts.bold,
          fontWeight: '700',
          color: c.surfaceHeaderMuted,
          letterSpacing: 0.3,
        },
        branchName: {
          ...textStart,
          fontSize: typography.body,
          fontFamily: fonts.extraBold,
          fontWeight: '800',
          color: c.surfaceHeaderFg,
        },
        meta: {
          ...textStart,
          fontSize: typography.tiny,
          fontFamily: fonts.medium,
          color: c.surfaceHeaderMuted,
        },
      }),
    [c],
  );
}
