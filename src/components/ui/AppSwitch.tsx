import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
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
 * RTL-safe toggle switch.
 * react-native-web's built-in Switch detaches its thumb in RTL (`dir="rtl"`),
 * so we render a deterministic `direction: 'ltr'` pill track + aligned thumb.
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

  return (
    <Pressable
      onPress={() => {
        if (!disabled) onValueChange(!value);
      }}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      style={({ pressed }) => [
        styles.track,
        {
          backgroundColor: value ? onTrack : offTrack,
          opacity: disabled ? 0.5 : pressed ? 0.86 : 1,
          justifyContent: 'center',
          alignItems: value ? 'flex-end' : 'flex-start',
        },
      ]}
    >
      <View style={[styles.thumb, { backgroundColor: thumbColor }]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: 48,
    height: 28,
    borderRadius: 999,
    paddingHorizontal: 3,
    flexShrink: 0,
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
