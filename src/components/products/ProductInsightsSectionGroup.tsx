import React, { useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { flexRow, textStart } from '@/constants/layout';
import { spacing, radius } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import { Text } from '@/components/ui/AppText';

type Props = {
  title?: string;
  subtitle?: string;
  step?: number;
  isFirst?: boolean;
  columns?: 1 | 2;
  children: React.ReactNode;
};

function formatStep(step: number): string {
  return step.toLocaleString('ar-EG-u-nu-latn');
}

export function ProductInsightsSectionGroup({ title, subtitle, isFirst, columns = 1, children }: Props) {
  const c = useColors();
  const { width, height } = useWindowDimensions();
  const isTabletLandscape = width >= 900 && width > height;
  const useColumns = columns === 2 && isTabletLandscape;
  const styles = useMemo(() => createStyles(c, isFirst), [c, isFirst]);

  const childArray = React.Children.toArray(children).filter(Boolean);

  return (
    <View style={styles.group}>
      {title ? (
        <View style={styles.titleBlock}>
          <View style={styles.titleRow}>
            <View style={[styles.accentBar, { backgroundColor: c.accent }]} />
            <Text style={styles.title}>{title}</Text>
          </View>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
      ) : null}
      {useColumns ? (
        <View style={styles.columnsRow}>
          {childArray.map((child, index) => (
            <View key={index} style={styles.column}>
              {child}
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.stack}>{childArray}</View>
      )}
    </View>
  );
}

function createStyles(c: ReturnType<typeof useColors>, isFirst?: boolean) {
  return StyleSheet.create({
    group: {
      gap: spacing.md,
      marginTop: isFirst ? spacing.xs : spacing.md,
    },
    titleBlock: {
      gap: 2,
    },
    titleRow: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
    },
    accentBar: {
      width: 4,
      height: 18,
      borderRadius: radius.xs,
    },
    title: {
      ...textStart,
      fontSize: typography.sectionTitle,
      fontFamily: fonts.bold,
      color: c.text,
    },
    subtitle: {
      ...textStart,
      fontSize: typography.caption,
      fontFamily: fonts.medium,
      color: c.textMuted,
      paddingStart: spacing.md,
    },
    stack: { gap: spacing.md },
    columnsRow: {
      ...flexRow,
      alignItems: 'flex-start',
      gap: spacing.md,
    },
    column: {
      flex: 1,
      minWidth: 0,
      gap: spacing.md,
    },
  });
}
