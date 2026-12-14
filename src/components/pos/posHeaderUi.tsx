import React, { useMemo } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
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
        backgroundColor: c.surface,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: c.border,
      }}
    >
      <MaterialIcons name="storefront" size={icon} color={c.text} />
    </View>
  );
}

const FRONT_ONLINE_SOLID = '#15803D';
const FRONT_SOLID_FG = '#FFFFFF';
const FRONT_SOLID_DOT = 'rgba(255,255,255,0.9)';

export function PosOnlineChip({ compact }: { compact?: boolean }) {
  const c = useColors();
  const isOnline = useNetworkStore((s) => s.isOnline);
  const styles = useMemo(() => createChipStyles(c), [c]);
  return (
    <View
      accessibilityRole="text"
      style={[styles.chip, isOnline ? styles.chipOnline : styles.chipOffline, compact && styles.chipCompact]}
    >
      <View style={[styles.dot, { backgroundColor: FRONT_SOLID_DOT }]} />
      <MaterialIcons
        name={isOnline ? 'wifi' : 'wifi-off'}
        size={compact ? 12 : 13}
        color={FRONT_SOLID_FG}
      />
      <Text style={[styles.chipText, styles.chipTextSolid]} numberOfLines={1}>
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
      <MaterialIcons
        name={active ? 'verified' : 'schedule'}
        size={13}
        color={active ? c.success : c.warning}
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
      height: 26,
      paddingHorizontal: 9,
      borderRadius: 999,
      borderWidth: 1,
      maxWidth: 148,
    },
    chipCompact: { height: 24, paddingHorizontal: 8, gap: 4 },
    chipOnline: {
      backgroundColor: FRONT_ONLINE_SOLID,
      borderColor: 'transparent',
    },
    chipOffline: {
      backgroundColor: c.danger,
      borderColor: 'transparent',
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
    chipText: { fontSize: 11, fontFamily: fonts.bold, fontWeight: '700' },
    chipTextSolid: { color: FRONT_SOLID_FG },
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
