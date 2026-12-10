import React from 'react';
import { Platform, Pressable, Switch, View, type SwitchProps } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { shadows } from '@/constants/spacing';

type Props = Pick<SwitchProps, 'value' | 'onValueChange' | 'disabled' | 'trackColor' | 'thumbColor' | 'accessibilityLabel'> & {
  /** Set true when an outer interactive SwitchRow already owns `role="switch"` */
  decorative?: boolean;
};

/**
 * React Native Web's built-in Switch mixes style-compiled `start` with CSS `insetInlineStart`
 * which detaches the thumb outside the track in RTL Web. On Web we render a crisp RTL-safe toggle;
 * on native iOS/Android we preserve native Switch.
 */
export function AppSwitch({
  value = false,
  onValueChange,
  disabled = false,
  trackColor,
  thumbColor,
  accessibilityLabel,
  decorative = false,
}: Props) {
  const c = useColors();

  if (Platform.OS !== 'web') {
    return (
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={trackColor ?? { false: c.border, true: c.accent }}
        thumbColor={thumbColor}
        accessibilityLabel={accessibilityLabel}
      />
    );
  }

  const activeBg = trackColor?.true ?? c.accent;
  const inactiveBg = trackColor?.false ?? c.border;
  const thumbBg = thumbColor ?? c.surface;

  const checked = Boolean(value);

  return (
    <Pressable
      onPress={
        decorative
          ? undefined
          : () => {
              if (!disabled) onValueChange?.(!checked);
            }
      }
      disabled={disabled || decorative}
      accessible={!decorative}
      accessibilityRole={decorative ? undefined : 'switch'}
      accessibilityLabel={decorative ? undefined : accessibilityLabel}
      accessibilityState={decorative ? undefined : { checked, disabled: Boolean(disabled) }}
      {...(decorative
        ? ({ 'aria-hidden': true, tabIndex: -1 } as Record<string, unknown>)
        : ({ 'aria-checked': checked } as Record<string, unknown>))}
      style={({ pressed }) => ({
        width: 46,
        height: 26,
        borderRadius: 13,
        padding: 3,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: value ? 'flex-end' : 'flex-start',
        backgroundColor: value ? activeBg : inactiveBg,
        opacity: disabled ? 0.5 : pressed ? 0.88 : 1,
      })}
    >
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 10,
          backgroundColor: thumbBg,
          ...shadows.sm,
        }}
      />
    </Pressable>
  );
}
