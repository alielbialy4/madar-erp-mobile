import React from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useColors } from '@/hooks/useColors';

export type AppSwitchProps = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  trackColor?: { false?: string; true?: string };
  thumbColor?: string;
};

/**
 * RTL-safe, keyboard & screen-reader accessible toggle switch.
 * Renders a deterministic pill track + aligned thumb so react-native-web's
 * Switch cannot detach its thumb in RTL (`dir="rtl"`), with a >=44pt hit area.
 */
export function AppSwitch({
  value,
  onValueChange,
  disabled = false,
  accessibilityLabel,
  trackColor,
  thumbColor = '#FFFFFF',
}: AppSwitchProps) {
  const c = useColors();
  const offTrack = trackColor?.false ?? c.borderStrong;
  const onTrack = trackColor?.true ?? c.brandAccent;

  const toggle = () => {
    if (!disabled) onValueChange(!value);
  };

  const webA11yProps =
    Platform.OS === 'web'
      ? {
          'aria-checked': value,
          onKeyDown: (e: { key?: string; preventDefault?: () => void }) => {
            if (e.key === ' ') {
              e.preventDefault?.();
              toggle();
            }
          },
        }
      : {};

  return (
    <Pressable
      onPress={toggle}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      {...(webA11yProps as Record<string, unknown>)}
      style={({ pressed }) => [
        styles.hitTarget,
        { opacity: disabled ? 0.5 : pressed ? 0.86 : 1 },
      ]}
    >
      <View
        style={[
          styles.track,
          {
            backgroundColor: value ? onTrack : offTrack,
            justifyContent: 'center',
            alignItems: value ? 'flex-end' : 'flex-start',
          },
        ]}
      >
        <View style={[styles.thumb, { backgroundColor: thumbColor }]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hitTarget: {
    minWidth: 48,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  track: {
    width: 48,
    height: 28,
    borderRadius: 999,
    paddingHorizontal: 3,
  },
  thumb: {
    width: 22,
    height: 22,
    borderRadius: 999,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.22,
    shadowRadius: 2,
    elevation: 2,
  },
});
