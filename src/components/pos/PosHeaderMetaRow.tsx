import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppText as Text } from '@/components/ui/AppText';
import type { AppColors } from '@/constants/colors';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';

export function formatCompactSyncTime(lastSyncedLabel?: string | null): string | null {
  if (!lastSyncedLabel) return null;
  const afterComma = lastSyncedLabel.includes('،')
    ? lastSyncedLabel.split('،').pop()?.trim()
    : lastSyncedLabel.includes(',')
      ? lastSyncedLabel.split(',').pop()?.trim()
      : lastSyncedLabel.trim();
  if (!afterComma) return lastSyncedLabel;
  return afterComma.replace(/(\d{1,2}:\d{2}):\d{2}/, '$1');
}

type Props = {
  cashierName?: string | null;
  registerLabel?: string | null;
  lastSyncedLabel?: string | null;
  compact?: boolean;
};

/** Compact, human-readable POS header metadata without internal UUIDs or verbose timestamps. */
export function PosHeaderMetaRow({ cashierName, registerLabel, lastSyncedLabel, compact = false }: Props) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const compactSyncTime = useMemo(() => formatCompactSyncTime(lastSyncedLabel), [lastSyncedLabel]);

  if (!cashierName && !registerLabel && !compactSyncTime) return null;

  return (
    <View style={[styles.metaRow, compact && styles.metaRowCompact]}>
      {cashierName ? (
        <View style={styles.metaItem}>
          <MaterialIcons name="person-outline" size={13} color={c.textMuted} />
          <Text style={styles.metaCashier} numberOfLines={1}>
            {cashierName}
          </Text>
        </View>
      ) : null}

      {registerLabel ? (
        <View style={styles.registerPill}>
          <MaterialIcons name="point-of-sale" size={11} color={c.primary} />
          <Text style={styles.registerText} numberOfLines={1}>
            {registerLabel}
          </Text>
        </View>
      ) : null}

      {compactSyncTime ? (
        <View style={styles.syncPill}>
          <MaterialIcons name="sync" size={11} color={c.textMuted} />
          <Text style={styles.metaSync} numberOfLines={1}>
            {compactSyncTime}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function createStyles(c: AppColors) {
  return StyleSheet.create({
    metaRow: {
      ...flexRow,
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: spacing.xs + 2,
      paddingTop: 2,
    },
    metaRowCompact: {
      flexWrap: 'nowrap',
      gap: 4,
      paddingTop: 0,
      paddingHorizontal: 2,
    },
    metaItem: {
      ...flexRow,
      alignItems: 'center',
      gap: 4,
      flexShrink: 1,
      minWidth: 0,
    },
    metaCashier: {
      ...textStart,
      fontSize: 12,
      fontFamily: fonts.bold,
      fontWeight: '700',
      color: c.text,
    },
    registerPill: {
      ...flexRow,
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: radius.pill,
      backgroundColor: c.primarySoftMuted,
      borderWidth: 1,
      borderColor: c.primarySoftBorder,
      flexShrink: 0,
    },
    registerText: {
      fontSize: 11,
      fontFamily: fonts.bold,
      fontWeight: '700',
      color: c.primary,
    },
    syncPill: {
      ...flexRow,
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: radius.pill,
      backgroundColor: c.surfaceMuted,
      flexShrink: 0,
    },
    metaSync: {
      fontSize: 11,
      fontFamily: fonts.medium,
      color: c.textMuted,
    },
  });
}
