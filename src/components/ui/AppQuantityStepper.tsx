import React, { useCallback } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { AppIcon } from './AppIcon';
import { AppText } from './AppText';
import { useColors } from '@/hooks/useColors';
import { useSurface } from '@/providers/SurfaceContext';
import { fonts } from '@/constants/fonts';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { haptics } from '@/utils/haptics';

export type AppQuantityStepperProps = {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  size?: 'sm' | 'default';
  disabled?: boolean;
  style?: ViewStyle;
};

/**
 * MADAR SIGNATURE Rapid Quantity Stepper
 * Optimized for POS cart lines, table orders, and inventory counts with tabular Inter digits
 * and rate-limited tactile feedback.
 */
export function AppQuantityStepper({
  value,
  onChange,
  min = 0,
  max = 999999,
  step = 1,
  unit,
  size = 'default',
  disabled = false,
  style,
}: AppQuantityStepperProps) {
  const c = useColors();
  const s = useSurface();
  const canDecrement = !disabled && value - step >= min - 1e-9;
  const canIncrement = !disabled && value + step <= max + 1e-9;
  const btnSize = size === 'sm' ? 34 : 40;

  const roundStep = (n: number) => Math.round(n * 10000) / 10000;

  const handleDecrement = useCallback(() => {
    if (!canDecrement) return;
    haptics.selection();
    onChange(Math.max(min, roundStep(value - step)));
  }, [canDecrement, min, onChange, step, value]);

  const handleIncrement = useCallback(() => {
    if (!canIncrement) return;
    haptics.selection();
    onChange(Math.min(max, roundStep(value + step)));
  }, [canIncrement, max, onChange, step, value]);

  return (
    <View
      style={[
        styles.shell,
        {
          backgroundColor: s.isDark ? s.nestedBg : c.surfaceSecondary,
          borderColor: s.border,
          opacity: disabled ? 0.52 : 1,
        },
        style,
      ]}
    >
      <Pressable
        onPress={handleDecrement}
        disabled={!canDecrement}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel="تقليل الكمية"
        style={({ pressed }) => [
          styles.stepBtn,
          {
            width: btnSize,
            height: btnSize,
            backgroundColor: pressed && canDecrement ? s.actionSecondaryPressed : s.actionSecondaryBg,
            opacity: canDecrement ? 1 : 0.42,
          },
        ]}
      >
        <AppIcon name="minus" size={15} color={s.actionSecondaryFg} weight="bold" />
      </Pressable>

      <View style={styles.valueWrap}>
        <AppText numeric style={[styles.valueText, { color: s.text }]}>
          {Number.isFinite(value) ? value.toLocaleString('en-US', { maximumFractionDigits: 3 }) : '0'}
        </AppText>
        {unit ? (
          <AppText style={[styles.unitText, { color: s.textMuted }]} numberOfLines={1}>
            {unit}
          </AppText>
        ) : null}
      </View>

      <Pressable
        onPress={handleIncrement}
        disabled={!canIncrement}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel="زيادة الكمية"
        style={({ pressed }) => [
          styles.stepBtn,
          {
            width: btnSize,
            height: btnSize,
            backgroundColor: pressed && canIncrement ? c.primaryPressed : c.primary,
            opacity: canIncrement ? 1 : 0.42,
          },
        ]}
      >
        <AppIcon name="plus" size={15} color={c.primaryForeground} weight="bold" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    ...flexRow,
    alignItems: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    padding: 3,
    gap: spacing.xs,
    alignSelf: 'flex-start',
  },
  stepBtn: {
    borderRadius: radius.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  valueWrap: {
    ...flexRow,
    alignItems: 'baseline',
    justifyContent: 'center',
    minWidth: 46,
    paddingHorizontal: spacing.xs + 2,
    gap: 4,
  },
  valueText: {
    fontFamily: fonts.numericBold,
    fontWeight: '700',
    fontSize: typography.rowPrimary,
  },
  unitText: {
    fontFamily: fonts.medium,
    fontSize: typography.statusText,
  },
});
