import React, { useMemo } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { elevation } from '@/constants/elevation';
import { flexRow } from '@/constants/layout';
import { controlHeight, spacing, radius } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import { useSurface } from '@/providers/SurfaceContext';

type IconName = string;

type Props = {
  label: string;
  icon?: IconName;
  variant?: 'primary' | 'secondary';
  fill?: boolean;
  onPress: () => void;
};

export function HeroActionChip({ label, icon, variant = 'secondary', fill, onPress }: Props) {
  const c = useColors();
  const s = useSurface();
  const isPrimary = variant === 'primary';
  const styles = useMemo(() => createStyles(c, s.isDark, isPrimary, fill), [c, s.isDark, isPrimary, fill]);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.chip, elevation(c, 'sm'), pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {icon ? (
        <AppIcon
          name={icon}
          size={17}
          color={isPrimary ? c.primaryForeground : s.actionSecondaryFg}
          weight={isPrimary ? 'bold' : 'duotone'}
        />
      ) : null}
      <AppText style={styles.label} numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

function createStyles(
  c: ReturnType<typeof useColors>,
  onDarkSurface: boolean,
  isPrimary: boolean,
  fill?: boolean,
) {
  const secBg = onDarkSurface ? c.actionDarkSecondaryBg : c.actionSecondaryBg;
  const secPressed = onDarkSurface ? c.actionDarkSecondaryPressed : c.actionSecondaryPressed;
  const secFg = onDarkSurface ? c.actionDarkSecondaryFg : c.actionSecondaryFg;
  const secBorder = onDarkSurface ? c.actionDarkSecondaryBorder : c.actionSecondaryBg;

  return StyleSheet.create({
    chip: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs + 2,
      paddingHorizontal: fill ? spacing.sm : spacing.lg,
      paddingVertical: spacing.xs + 2,
      borderRadius: radius.button,
      minHeight: controlHeight.button - 4,
      ...(fill ? { flexGrow: 1, flexShrink: 0, minWidth: 112 } : {}),
      ...(isPrimary
        ? { backgroundColor: c.primary, borderWidth: 1, borderColor: c.primary }
        : {
            backgroundColor: secBg,
            borderWidth: 1,
            borderColor: secBorder,
          }),
    },
    pressed: { backgroundColor: isPrimary ? c.primaryPressed : secPressed },
    label: {
      fontSize: 13,
      fontFamily: fonts.bold,
      color: isPrimary ? c.primaryForeground : secFg,
    },
  });
}
