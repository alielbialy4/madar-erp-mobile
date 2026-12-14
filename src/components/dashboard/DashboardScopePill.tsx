import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { spacing, radius } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { Text } from '@/components/ui/AppText';
import { appWritingDirection } from '@/constants/layout';

type Props = {
  label: string;
  dotColor?: string;
  variant?: 'default' | 'hero';
};

export function DashboardScopePill({ label, dotColor, variant = 'default' }: Props) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c, dotColor, variant), [c, dotColor, variant]);

  return (
    <View style={styles.pill}>
      <View style={styles.dot} />
      <Text style={styles.text}>{label}</Text>
    </View>
  );
}

function createStyles(
  c: ReturnType<typeof useColors>,
  dotColor?: string,
  variant: 'default' | 'hero' = 'default',
) {
  const isHero = variant === 'hero';
  const resolvedDot = isHero && dotColor === c.accent ? c.brandAccent : (dotColor ?? (isHero ? c.brandAccent : c.accent));

  return StyleSheet.create({
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 11,
      paddingVertical: isHero ? 4.5 : 6,
      borderRadius: radius.pill,
      backgroundColor: isHero ? 'rgba(255, 255, 255, 0.10)' : c.surface,
      borderWidth: 1,
      borderColor: isHero ? 'rgba(214, 226, 245, 0.22)' : c.border,
    },
    dot: {
      width: 6.5,
      height: 6.5,
      borderRadius: radius.pill,
      backgroundColor: resolvedDot,
    },
    text: {
      fontSize: typography.tiny,
      fontFamily: fonts.bold,
      color: isHero ? '#F2F5FA' : c.text,
      writingDirection: appWritingDirection,
    },
  });
}
