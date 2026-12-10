import React from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from './AppText';
import { useColors } from '@/hooks/useColors';
import { elevation } from '@/constants/elevation';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';

type Option<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
};

export function AppSegmentedControl<T extends string>({ options, value, onChange }: Props<T>) {
  const c = useColors();
  return (
    <View
      style={{
        ...flexRow,
        backgroundColor: c.surfaceMuted,
        borderRadius: radius.button,
        padding: 3,
        borderWidth: 1,
        borderColor: c.border,
        gap: 2,
      }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[
              {
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                paddingVertical: 6,
                paddingHorizontal: spacing.sm,
                borderRadius: radius.sm,
                minHeight: 34,
                backgroundColor: active ? c.surface : 'transparent',
                borderWidth: active ? 1 : 0,
                borderColor: active ? c.borderSubtle : 'transparent',
              },
              active ? elevation(c, 'sm') : undefined,
            ]}
          >
            <AppText
              style={{
                fontSize: typography.controlLabel,
                fontFamily: active ? fonts.bold : fonts.medium,
                fontWeight: active ? '700' : '500',
                color: active ? c.text : c.textMuted,
              }}
              numberOfLines={1}
            >
              {opt.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
