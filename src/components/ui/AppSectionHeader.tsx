import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { flexRow, textStart } from '@/constants/layout';
import { useSurface, type SurfaceTokens } from '@/providers/SurfaceContext';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { Text } from '@/components/ui/AppText';

export function AppSectionHeader({ title, action }: { title: string; action?: React.ReactNode }) {
  const s = useSurface();
  const styles = useMemo(() => createStyles(s), [s]);

  return (
    <View style={styles.row}>
      <Text style={styles.title}>{title}</Text>
      {action}
    </View>
  );
}

function createStyles(s: SurfaceTokens) {
  return StyleSheet.create({
    row: { ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
    title: {
      ...textStart,
      flex: 1,
      color: s.text,
      fontSize: typography.cardTitle,
      fontFamily: fonts.bold,
      fontWeight: '700',
    },
  });
}
