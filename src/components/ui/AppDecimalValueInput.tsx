import React, { useEffect, useState } from 'react';
import { AppInput } from '@/components/ui/AppInput';

type Props = Omit<React.ComponentProps<typeof AppInput>, 'value' | 'onChangeText'> & {
  value: number | null | undefined;
  emptyWhenZero?: boolean;
  fallbackValue?: number;
  allowNull?: boolean;
  onChangeValue: (next: number | null) => void;
};

export function AppDecimalValueInput({
  value,
  emptyWhenZero = false,
  fallbackValue = 0,
  allowNull = false,
  onChangeValue,
  ...rest
}: Props) {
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

  return (
    <AppInput
      {...rest}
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
