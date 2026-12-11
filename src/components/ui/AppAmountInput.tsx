import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { AppInput } from './AppInput';
import { money, normalizeCurrencyLabel } from '@/utils/format';
import { textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

type Props = {
  label?: string;
  value: string;
  onChangeText: (value: string) => void;
  currency?: string;
  placeholder?: string;
  helperText?: string;
  error?: string;
  required?: boolean;
  editable?: boolean;
};

/**
 * Specialized Financial Amount Input
 * Preserves natural intermediate decimal typing (`12.`, `0.05`) without premature rounding,
 * displays an inline currency badge, and renders formatted preview below when non-empty.
 */
export function AppAmountInput({
  label,
  value,
  onChangeText,
  currency,
  placeholder = '0.00',
  helperText,
  error,
  required,
  editable,
}: Props) {
  const c = useColors();
  const sanitize = (raw: string): string => {
    const normalized = raw.replace(/,/g, '.').replace(/[^\d.]/g, '');
    const firstDot = normalized.indexOf('.');
    if (firstDot === -1) return normalized;
    return normalized.slice(0, firstDot + 1) + normalized.slice(firstDot + 1).replace(/\./g, '');
  };

  const clean = sanitize(value);
  const currencyBadge = normalizeCurrencyLabel(currency);

  return (
    <View style={{ gap: 4 }}>
      <AppInput
        label={label}
        value={clean}
        placeholder={placeholder}
        onChangeText={(text) => onChangeText(sanitize(text))}
        keyboardType="decimal-pad"
        numeric
        error={error}
        helperText={helperText}
        required={required}
        editable={editable}
        suffix={
          <View style={[styles.currencyPill, { backgroundColor: c.surfaceSecondary, borderColor: c.borderSubtle }]}>
            <AppText translate={false} style={[styles.currencyText, { color: c.textSecondary }]}>
              {currencyBadge}
            </AppText>
          </View>
        }
      />
      {clean && !error ? (
        <AppText numeric style={[styles.preview, { color: c.textMuted }]}>
          {money(Number(clean) || 0)}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  currencyPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  currencyText: {
    fontSize: typography.statusText,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  preview: {
    ...textStart,
    fontSize: typography.helper,
  },
});
