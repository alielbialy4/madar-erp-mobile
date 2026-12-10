import React, { createElement } from 'react';
import { View } from 'react-native';
import { AppText } from './AppText';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

type Props = {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  required?: boolean;
  minimumDate?: Date;
  maximumDate?: Date;
  disabled?: boolean;
};

function toIsoDate(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function AppDatePicker({ label, value, onChange, error, required, minimumDate, maximumDate, disabled = false }: Props) {
  const c = useColors();
  const dateInput = createElement('input', {
    type: 'date',
    value: value || '',
    min: minimumDate ? toIsoDate(minimumDate) : undefined,
    max: maximumDate ? toIsoDate(maximumDate) : undefined,
    disabled,
    required,
    'aria-label': label,
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => onChange(event.currentTarget.value),
    style: {
      boxSizing: 'border-box',
      width: '100%',
      minHeight: 44,
      borderWidth: 1,
      borderStyle: 'solid',
      borderColor: error ? c.danger : c.border,
      borderRadius: radius.md,
      padding: `0 ${spacing.md}px`,
      color: c.text,
      backgroundColor: c.surface,
      fontFamily: fonts.medium,
      fontSize: typography.body,
      direction: 'ltr',
      textAlign: 'left',
      opacity: disabled ? 0.55 : 1,
    } as React.CSSProperties,
  });

  return (
    <View style={{ gap: spacing.xs }}>
      {label ? (
        <AppText style={{ color: c.text, fontSize: typography.label, fontFamily: fonts.medium, fontWeight: '600' }}>
          {label}{required ? ' *' : ''}
        </AppText>
      ) : null}
      {dateInput}
      {error ? <AppText style={{ color: c.danger, fontSize: typography.tiny }}>{error}</AppText> : null}
    </View>
  );
}
