import React from 'react';
import { Pressable, View } from 'react-native';
import { flexRow, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import { useSurface } from '@/providers/SurfaceContext';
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
  /** Defaults to Web-consistent 'dropdown' trigger so filter bars & forms never explode into multi-row chip clouds. */
  mode?: 'dropdown' | 'pills';
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  error?: string;
};

export function AppSelect({
  label,
  value,
  options,
  onChange,
  variant = 'soft',
  mode = 'dropdown',
  placeholder,
  disabled,
  required,
  error,
}: Props) {
  const c = useColors();
  const s = useSurface();

  if (mode === 'dropdown') {
    return (
      <AppPicker
        label={label}
        value={value ?? ''}
        options={options}
        onChange={(v) => onChange(v ?? '')}
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        error={error}
      />
    );
  }

  return (
    <View style={{ gap: 5 }}>
      {label ? (
        <AppText style={{ color: s.text, fontFamily: fonts.bold, fontSize: typography.controlLabel, ...textStart }}>
          {label}
        </AppText>
      ) : null}
      <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs + 2 }}>
        {options.map((option, index) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={`${option.value}-${index}`}
              onPress={() => onChange(option.value)}
              disabled={disabled}
              style={{
                minHeight: 36,
                borderRadius: radius.button,
                borderWidth: 1,
                borderColor: selected ? c.primary : s.border,
                paddingHorizontal: spacing.md,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: selected
                  ? c.primary
                  : s.isDark
                    ? s.actionSecondaryBg
                    : c.surface,
              }}
            >
              <AppText
                style={{
                  fontSize: typography.controlLabel,
                  color: selected ? c.primaryForeground : s.text,
                  fontFamily: selected ? fonts.bold : fonts.medium,
                }}
              >
                {option.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
