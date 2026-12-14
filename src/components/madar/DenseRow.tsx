import React from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { useColors } from '@/hooks/useColors';
import { useSurface } from '@/providers/SurfaceContext';
import { flexRow } from '@/constants/layout';
import { rowHeight, spacing } from '@/constants/spacing';
import { textStyle } from '@/constants/textStyles';
import { chevronForwardIcon } from '@/utils/rtl';

export type DenseRowProps = {
  primary: string;
  secondary?: string;
  meta?: string;
  inlineStatus?: React.ReactNode;
  leading?: React.ReactNode;
  status?: React.ReactNode;
  trailing?: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  height?: number;
  style?: ViewStyle;
  showDivider?: boolean;
  selected?: boolean;
  primaryNumberOfLines?: number;
};

export function DenseRow({
  primary,
  secondary,
  meta,
  inlineStatus,
  leading,
  status,
  trailing,
  onPress,
  onLongPress,
  height = rowHeight.dense,
  style,
  showDivider = true,
  selected = false,
  primaryNumberOfLines = 2,
}: DenseRowProps) {
  const c = useColors();
  const s = useSurface();
  const isInteractive = Boolean(onPress || onLongPress);

  const renderBody = (pressed = false) => (
    <View
      style={[
        styles.row,
        {
          minHeight: height,
          backgroundColor: selected
            ? s.isDark
              ? c.surfaceNavyElevated
              : c.selectedSurface
            : pressed
              ? s.pressedBg
              : s.isDark
                ? s.bg
                : c.surface,
          borderBottomColor: showDivider ? s.divider : 'transparent',
          borderBottomWidth: showDivider ? 1 : 0,
          borderStartWidth: selected ? 3 : 0,
          borderStartColor: selected ? c.selectedBorder : 'transparent',
        },
        style,
      ]}
    >
      {leading}
      <View style={styles.body}>
        <AppText style={[textStyle('rowPrimary'), { color: s.text }]} numberOfLines={primaryNumberOfLines}>
          {primary}
        </AppText>
        {inlineStatus || secondary ? (
          <View style={styles.secondaryLine}>
            {inlineStatus}
            {secondary ? (
              <AppText style={[textStyle('rowSecondary'), { color: s.textSecondary, flexShrink: 1 }]} numberOfLines={2}>
                {secondary}
              </AppText>
            ) : null}
          </View>
        ) : null}
        {meta ? (
          <AppText style={[textStyle('metadata'), { color: s.textMuted }]} numberOfLines={1}>
            {meta}
          </AppText>
        ) : null}
      </View>
      {status}
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
      {isInteractive && !trailing ? (
        <AppIcon name={chevronForwardIcon()} size={16} color={s.iconMuted} weight="bold" />
      ) : null}
    </View>
  );

  if (!isInteractive) return renderBody(false);
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} accessibilityRole="button" accessibilityState={{ selected }}>
      {({ pressed }) => renderBody(pressed)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 3,
  },
  body: { flex: 1, gap: 3, minWidth: 110 },
  secondaryLine: { ...flexRow, alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs + 2 },
  trailing: { alignItems: 'flex-end', gap: 4, flexShrink: 1, maxWidth: '46%' },
});
