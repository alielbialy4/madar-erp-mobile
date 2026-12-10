import React, { useMemo } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppText } from '@/components/ui/AppText';
import { elevation } from '@/constants/elevation';
import { flexRow } from '@/constants/layout';
import { controlHeight, spacing, radius } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';

type IconName = keyof typeof MaterialIcons.glyphMap;

type Props = {
  label: string;
  icon?: IconName;
  variant?: 'primary' | 'secondary';
  fill?: boolean;
  onPress: () => void;
};

export function HeroActionChip({ label, icon, variant = 'secondary', fill, onPress }: Props) {
  const c = useColors();
  const isPrimary = variant === 'primary';
  const styles = useMemo(() => createStyles(c, isPrimary, fill), [c, isPrimary, fill]);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.chip, elevation(c, 'sm'), pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {icon ? (
        <MaterialIcons name={icon} size={17} color={isPrimary ? c.primaryForeground : c.textMuted} />
      ) : null}
      <AppText style={styles.label} numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

function createStyles(c: ReturnType<typeof useColors>, isPrimary: boolean, fill?: boolean) {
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
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.border,
          }),
    },
    pressed: { backgroundColor: isPrimary ? c.primaryPressed : c.surfaceMuted },
    label: {
      fontSize: 13,
      fontFamily: fonts.bold,
      color: isPrimary ? c.primaryForeground : c.text,
    },
  });
}
