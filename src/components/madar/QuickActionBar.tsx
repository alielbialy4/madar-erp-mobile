import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { useColors } from '@/hooks/useColors';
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
  wrap?: boolean;
};

export function QuickActionBar({ actions, wrap = false }: Props) {
  const c = useColors();
  if (!actions.length) return null;

  const content = actions.map((action) => {
    const color =
      action.tone === 'danger' ? c.danger
        : action.tone === 'accent' ? c.accent
          : c.text;
    return (
      <Pressable
        key={action.id}
        onPress={action.onPress}
        style={({ pressed }) => [
          styles.btn,
          {
            backgroundColor: c.surface,
            borderColor: c.border,
            opacity: pressed ? 0.8 : 1,
          },
        ]}
      >
        {action.icon ? <AppIcon name={action.icon} size={16} color={color} /> : null}
        <AppText style={[textStyle('controlLabel'), { color }]}>{action.label}</AppText>
      </Pressable>
    );
  });

  if (wrap) {
    return <View style={[styles.row, styles.wrapRow]}>{content}</View>;
  }

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {content}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    ...flexRow,
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  wrapRow: {
    flexWrap: 'wrap',
  },
  btn: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: controlHeight.chip + 12,
    paddingHorizontal: spacing.md,
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
