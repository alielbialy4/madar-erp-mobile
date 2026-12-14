import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { useColors } from '@/hooks/useColors';
import { useSurface } from '@/providers/SurfaceContext';
import { flexRow } from '@/constants/layout';
import { controlHeight, radius, spacing } from '@/constants/spacing';
import { textStyle } from '@/constants/textStyles';
import type { ComponentProps } from 'react';

type IconName = ComponentProps<typeof AppIcon>['name'];

type Action = {
  id: string;
  label: string;
  icon?: IconName;
  onPress: () => void;
  tone?: 'default' | 'danger' | 'accent';
};

type Props = {
  actions: Action[];
};

export function QuickActionBar({ actions }: Props) {
  const c = useColors();
  const s = useSurface();
  if (!actions.length) return null;

  return (
    <View style={styles.row}>
      {actions.map((action) => {
        const isDanger = action.tone === 'danger';
        const isAccent = action.tone === 'accent';
        const bg = isDanger
          ? c.solidDanger
          : isAccent
            ? c.primary
            : s.actionSecondaryBg;
        const pressedBg = isDanger
          ? c.danger
          : isAccent
            ? c.primaryPressed
            : s.actionSecondaryPressed;
        const fg = isDanger || isAccent ? c.primaryForeground : s.actionSecondaryFg;
        const border = isDanger
          ? c.solidDanger
          : isAccent
            ? c.primary
            : s.isDark
              ? s.actionSecondaryBorder
              : s.actionSecondaryBg;
        return (
          <Pressable
            key={action.id}
            onPress={action.onPress}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            style={({ pressed }) => [
              styles.btn,
              {
                backgroundColor: pressed ? pressedBg : bg,
                borderColor: border,
              },
            ]}
          >
            {action.icon ? (
              <AppIcon
                name={action.icon}
                size={17}
                color={fg}
                weight={isAccent ? 'bold' : 'duotone'}
              />
            ) : null}
            <AppText style={[textStyle('controlLabel'), { color: fg, fontWeight: '700' }]}>
              {action.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  btn: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: controlHeight.chip + 12,
    paddingHorizontal: spacing.md,
    borderRadius: radius.control,
    borderWidth: 1,
  },
});
