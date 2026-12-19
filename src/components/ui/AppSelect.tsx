import React from 'react';
import { Pressable, View } from 'react-native';
import { flexRow, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { AppText } from './AppText';
import { AppPicker, type PickerOption } from './AppPicker';

export type SelectOption = PickerOption;

type Props = {
  label?: string;
  value?: string | null;
  options: SelectOption[];
  onChange: (value: string) => void;
  variant?: 'soft' | 'solid';
  required?: boolean;
  error?: string;
};

export function AppSelect({ label, value, options, onChange, variant = 'soft', required, error }: Props) {
  const c = useColors();

  if (options.length > 5) {
    return (
      <AppPicker
        label={label}
        value={value ?? null}
        options={options}
        onChange={(v) => onChange(v ?? '')}
        required={required}
        error={error}
      />
    );
  }

  return (
    <View style={{ gap: spacing.sm }}>
      {label ? (
        <View style={{ ...flexRow, alignItems: 'center', gap: 2 }}>
          <AppText style={{ color: c.text, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.label, ...textStart }}>
            {label}
          </AppText>
          {required ? <AppText style={{ color: c.danger, fontSize: typography.label }} translate={false}>*</AppText> : null}
        </View>
      ) : null}
      <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }} accessibilityRole="radiogroup">
        {options.map((option, index) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={`${option.value}-${index}`}
              onPress={() => onChange(option.value)}
              hitSlop={4}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={option.label}
              style={{
                minHeight: 42,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: error && !selected ? c.danger : selected ? c.accent : c.border,
                paddingHorizontal: spacing.md,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: selected
                  ? variant === 'solid' ? c.accent : c.accentSoft
                  : c.surface,
              }}
            >
              <AppText style={{
                fontSize: typography.label,
                color: selected
                  ? variant === 'solid' ? c.primaryForeground : c.accent
                  : c.text,
                fontFamily: selected ? fonts.bold : fonts.medium,
                fontWeight: selected ? '700' : '500',
              }}>
                {option.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      {error ? <AppText style={{ color: c.danger, fontSize: typography.tiny }}>{error}</AppText> : null}
    </View>
  );
}
