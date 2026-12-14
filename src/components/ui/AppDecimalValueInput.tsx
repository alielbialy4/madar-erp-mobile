import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppInput } from '@/components/ui/AppInput';
import { AppText } from '@/components/ui/AppText';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

type Props = Omit<React.ComponentProps<typeof AppInput>, 'value' | 'onChangeText'> & {
  value: number | null | undefined;
  emptyWhenZero?: boolean;
  fallbackValue?: number;
  allowNull?: boolean;
  unitLabel?: string;
  onChangeValue: (next: number | null) => void;
};

export function AppDecimalValueInput({
  value,
  emptyWhenZero = false,
  fallbackValue = 0,
  allowNull = false,
  unitLabel,
  suffix,
  onChangeValue,
  ...rest
}: Props) {
  const c = useColors();

  const formatProp = (v: number | null | undefined) => {
    if (v == null || !Number.isFinite(v)) return '';
    if (emptyWhenZero && v === 0) return '';
    return String(v);
  };

  const [draft, setDraft] = useState<string>(() => formatProp(value));

  useEffect(() => {
    const trimmed = draft.trim();
    if (trimmed.endsWith('.') || trimmed === '-' || /\.\d*0$/.test(trimmed)) {
      const parsedDraft = Number(trimmed);
      if (Number.isFinite(parsedDraft) && value === parsedDraft) {
        return;
      }
    }
    const parsedDraft = trimmed === '' ? (allowNull ? null : fallbackValue) : Number(trimmed);
    if (parsedDraft !== value) {
      setDraft(formatProp(value));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const resolvedSuffix =
    suffix ??
    (unitLabel ? (
      <View style={[styles.unitPill, { backgroundColor: c.surfaceSecondary, borderColor: c.borderSubtle }]}>
        <AppText style={[styles.unitText, { color: c.textSecondary }]}>{unitLabel}</AppText>
      </View>
    ) : undefined);

  return (
    <AppInput
      {...rest}
      numeric
      suffix={resolvedSuffix}
      keyboardType={rest.keyboardType ?? 'decimal-pad'}
      value={draft}
      onChangeText={(text) => {
        const normalized = text.replace(/,/g, '.');
        setDraft(normalized);
        const trimmed = normalized.trim();
        if (trimmed === '' || trimmed === '-' || trimmed === '.') {
          onChangeValue(allowNull ? null : fallbackValue);
          return;
        }
        const parsed = Number(trimmed);
        if (Number.isFinite(parsed)) {
          onChangeValue(parsed);
        }
      }}
    />
  );
}

const styles = StyleSheet.create({
  unitPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  unitText: {
    fontSize: typography.statusText,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
});
