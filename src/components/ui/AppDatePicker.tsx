import { designColors } from '@/constants/colors';
import React, { useMemo, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { flexRow, isRtl, textStart } from '@/constants/layout';
import { AppInput } from './AppInput';
import { AppText } from './AppText';
import { AppBottomSheet } from '@/components/layout/AppBottomSheet';
import { useColors } from '@/hooks/useColors';
import { useTu } from '@/i18n/useTu';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { AppButton } from './AppButton';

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

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoDate(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (match) return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return new Date();
}

export function AppDatePicker({ label, value, onChange, error, required, minimumDate, maximumDate, disabled = false }: Props) {
  const c = useColors();
  const tx = useTu();
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => parseIsoDate(value));

  const displayValue = useMemo(() => {
    if (!value) return '';
    const d = parseIsoDate(value);
    return d.toLocaleDateString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric' });
  }, [value]);

  const onNativeChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') setOpen(false);
    if (event.type === 'dismissed' || !selected) return;
    setDraft(selected);
    if (Platform.OS === 'android') onChange(toIsoDate(selected));
  };

  if (Platform.OS === 'web') {
    const cleanLabel = label ? label.replace(/\s*\*\s*$/, '') : undefined;
    const isDark = c.background === designColors.navy;
    const minStr = minimumDate ? toIsoDate(minimumDate) : undefined;
    const maxStr = maximumDate ? toIsoDate(maximumDate) : undefined;
    const webAriaLabel = cleanLabel ? tx(cleanLabel) : tx('اختر التاريخ');

    return (
      <View style={{ gap: spacing.xs }}>
        {cleanLabel ? (
          <View style={{ ...flexRow, alignItems: 'center', gap: 2 }}>
            <AppText style={{ color: c.text, fontSize: typography.label, fontFamily: fonts.medium, fontWeight: '600' }}>
              {cleanLabel}
            </AppText>
            {required ? (
              <AppText style={{ color: c.danger, fontSize: typography.label }} translate={false}>
                *
              </AppText>
            ) : null}
          </View>
        ) : null}
        <View
          style={[
            {
              minHeight: 44,
              borderWidth: focused ? 2 : 1,
              borderColor: error ? c.danger : focused ? c.ring : c.border,
              borderRadius: radius.md,
              paddingHorizontal: spacing.md,
              backgroundColor: disabled ? c.surfaceMuted : c.surface,
              justifyContent: 'center',
              opacity: disabled ? 0.7 : 1,
            },
          ]}
        >
          {React.createElement('input', {
            type: 'date',
            value: value || '',
            min: minStr,
            max: maxStr,
            disabled,
            required,
            'aria-label': webAriaLabel,
            onFocus: () => setFocused(true),
            onBlur: () => setFocused(false),
            onChange: (event: { target?: { value?: string } }) => {
              onChange(String(event?.target?.value ?? ''));
            },
            style: {
              width: '100%',
              height: '40px',
              border: 'none',
              outline: 'none',
              backgroundColor: 'transparent',
              color: value ? c.text : c.textCaption,
              fontSize: typography.body,
              fontFamily: 'inherit',
              textAlign: isRtl ? 'right' : 'left',
              direction: isRtl ? 'rtl' : 'ltr',
              cursor: disabled ? 'not-allowed' : 'pointer',
              colorScheme: isDark ? 'dark' : 'light',
              ...textStart,
            } as Record<string, unknown>,
          })}
        </View>
        {error ? <AppText style={{ color: c.danger, fontSize: typography.tiny }}>{error}</AppText> : null}
      </View>
    );
  }

  return (
    <View>
      <Pressable
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label ? `${label}${displayValue ? `: ${displayValue}` : ''}` : 'اختر التاريخ'}
        accessibilityState={{ disabled }}
        onPress={() => { setDraft(parseIsoDate(value)); setOpen(true); }}
        style={{ opacity: disabled ? 0.55 : 1 }}
      >
        <View pointerEvents="none">
          <AppInput label={label} value={displayValue || value} placeholder="اختر التاريخ" error={error} required={required} editable={false} />
        </View>
      </Pressable>

      {Platform.OS === 'android' && open ? (
        <DateTimePicker value={draft} mode="date" display="default" onChange={onNativeChange} minimumDate={minimumDate} maximumDate={maximumDate} />
      ) : null}

      {Platform.OS === 'ios' ? (
        <AppBottomSheet visible={open} onClose={() => setOpen(false)} title={label ?? 'اختر التاريخ'}>
          <View style={{ gap: spacing.md }}>
            <DateTimePicker value={draft} mode="date" display="spinner" onChange={onNativeChange} minimumDate={minimumDate} maximumDate={maximumDate} themeVariant={c.background === designColors.navy ? 'dark' : 'light'} />
            <AppButton title="تأكيد" onPress={() => { onChange(toIsoDate(draft)); setOpen(false); }} />
          </View>
        </AppBottomSheet>
      ) : null}
    </View>
  );
}
