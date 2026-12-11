import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { flexRow, appWritingDirection } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import { controlHeight, radius, spacing } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';
import { AppText } from './AppText';
import { haptics } from '@/utils/haptics';

export function AppChip({
  label,
  active,
  count,
  onPress,
  icon,
}: {
  label: string;
  active?: boolean;
  count?: number;
  onPress?: () => void;
  icon?: React.ReactNode;
}) {
  const c = useColors();

  return (
    <Pressable
      onPress={
        onPress
          ? () => {
              haptics.selection();
              onPress();
            }
          : undefined
      }
      disabled={!onPress}
      hitSlop={4}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={onPress ? { selected: Boolean(active) } : undefined}
      style={({ pressed }: { pressed?: boolean }) => [
        styles.chip,
        {
          borderColor: active ? c.primary : c.border,
          backgroundColor: active
            ? c.primary
            : pressed
              ? c.pressedSurface
              : c.surface,
        },
      ]}
    >
      {icon}
      <AppText
        style={{
          fontSize: typography.controlLabel,
          lineHeight: 18,
          fontFamily: active ? fonts.bold : fonts.medium,
          fontWeight: active ? '700' : '500',
          color: active ? c.primaryForeground : c.textSecondary,
          writingDirection: appWritingDirection,
        }}
        numberOfLines={1}
      >
        {label}
      </AppText>
      {count != null ? (
        <View
          style={[
            styles.countPill,
            {
              backgroundColor: active ? c.dockActivePill : c.surfaceSecondary,
            },
          ]}
        >
          <AppText
            numeric
            style={{
              fontSize: 11,
              fontFamily: fonts.numericBold,
              color: active ? c.onPrimary : c.textSecondary,
            }}
          >
            {count}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    ...flexRow,
    minHeight: controlHeight.chip,
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.md + 2,
    paddingVertical: 6,
    borderRadius: radius.control,
    borderWidth: 1,
  },
  countPill: {
    minWidth: 20,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
