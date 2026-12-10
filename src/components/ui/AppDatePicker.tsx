import React, { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppText } from './AppText';
import { AppButton } from './AppButton';
import { AppCalendarGrid } from './AppCalendarGrid';
import { RtlModalRoot } from '@/components/layout/RtlModalRoot';
import { useColors } from '@/hooks/useColors';
import { useLocaleStore } from '@/store/localeStore';
import { elevation } from '@/constants/elevation';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { flexRow, textStart } from '@/constants/layout';
import {
  dateToLocalDateString,
  formatCalendarDateLabel,
  normalizeYmd,
  parsePlainYmd,
  todayLocalDateString,
} from '@/utils/dateLocal';

export type AppDatePickerProps = {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  required?: boolean;
  minimumDate?: Date;
  maximumDate?: Date;
  minDate?: string;
  maxDate?: string;
  disabled?: boolean;
  clearable?: boolean;
};

export function AppDatePicker({
  label,
  value,
  onChange,
  placeholder,
  error,
  required,
  minimumDate,
  maximumDate,
  minDate,
  maxDate,
  disabled = false,
  clearable,
}: AppDatePickerProps) {
  const c = useColors();
  const language = useLocaleStore((s) => s.language);
  const { width } = useWindowDimensions();
  const isCompact = width < 640;

  const normalizedValue = useMemo(() => normalizeYmd(value), [value]);
  const effectiveMin = useMemo(
    () => normalizeYmd(minDate) || (minimumDate ? dateToLocalDateString(minimumDate) : undefined) || undefined,
    [minDate, minimumDate],
  );
  const effectiveMax = useMemo(
    () => normalizeYmd(maxDate) || (maximumDate ? dateToLocalDateString(maximumDate) : undefined) || undefined,
    [maxDate, maximumDate],
  );

  const canClear = (clearable ?? !required) && Boolean(normalizedValue) && !disabled;

  const copy = useMemo(() => {
    if (language === 'en') {
      return {
        placeholder: 'Select date',
        today: 'Today',
        clear: 'Clear',
        close: 'Close',
      };
    }
    if (language === 'fr') {
      return {
        placeholder: 'Choisir une date',
        today: 'Aujourd’hui',
        clear: 'Effacer',
        close: 'Fermer',
      };
    }
    return {
      placeholder: 'اختر التاريخ',
      today: 'اليوم',
      clear: 'مسح',
      close: 'إغلاق',
    };
  }, [language]);

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(() => parsePlainYmd(normalizedValue)?.year ?? new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(() => parsePlainYmd(normalizedValue)?.month ?? (new Date().getMonth() + 1));

  const openPicker = () => {
    if (disabled) return;
    const base = parsePlainYmd(normalizedValue);
    const now = new Date();
    setViewYear(base?.year ?? now.getFullYear());
    setViewMonth(base?.month ?? (now.getMonth() + 1));
    setOpen(true);
  };

  const formattedDisplay = useMemo(
    () => (normalizedValue ? formatCalendarDateLabel(normalizedValue, language) : ''),
    [normalizedValue, language],
  );

  const handlePickToday = () => {
    const t = todayLocalDateString();
    if (effectiveMin && t < effectiveMin) return;
    if (effectiveMax && t > effectiveMax) return;
    onChange(t);
    setOpen(false);
  };

  return (
    <View style={styles.fieldWrap}>
      {label ? (
        <View style={styles.labelRow}>
          <AppText style={[styles.labelText, { color: c.text }]}>{label}</AppText>
          {required ? (
            <AppText translate={false} style={{ color: c.danger, fontSize: typography.label }}>
              *
            </AppText>
          ) : null}
        </View>
      ) : null}

      <View
        style={[
          styles.triggerShell,
          {
            backgroundColor: disabled ? c.surfaceMuted : c.surface,
            borderColor: error ? c.danger : open ? c.ring : c.border,
            opacity: disabled ? 0.6 : 1,
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label ?? (formattedDisplay || copy.placeholder)}
          accessibilityState={{ disabled, expanded: open }}
          disabled={disabled}
          onPress={openPicker}
          style={styles.triggerMain}
        >
          <MaterialIcons name="calendar-today" size={16} color={normalizedValue ? c.accent : c.textMuted} />
          <AppText
            numberOfLines={1}
            style={[
              styles.triggerText,
              {
                color: normalizedValue ? c.text : c.textCaption,
                fontFamily: normalizedValue ? fonts.medium : fonts.regular,
              },
            ]}
          >
            {formattedDisplay || placeholder || copy.placeholder}
          </AppText>
          {normalizedValue ? (
            <AppText numeric translate={false} style={[styles.isoHint, { color: c.textMuted }]}>
              {normalizedValue}
            </AppText>
          ) : null}
        </Pressable>

        {canClear ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.clear}
            hitSlop={8}
            onPress={() => onChange('')}
            style={({ pressed }) => [
              styles.clearBtn,
              pressed && { backgroundColor: c.surfaceHover },
            ]}
          >
            <MaterialIcons name="close" size={16} color={c.textMuted} />
          </Pressable>
        ) : null}
      </View>

      {error ? <AppText style={[styles.errorText, { color: c.danger }]}>{error}</AppText> : null}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <RtlModalRoot style={StyleSheet.flatten([styles.modalRoot, isCompact ? styles.modalRootBottom : styles.modalRootCenter])}>
          <Pressable style={[styles.backdrop, { backgroundColor: c.overlay }]} onPress={() => setOpen(false)} />
          <View
            style={[
              styles.dialogCard,
              isCompact ? styles.dialogBottom : styles.dialogCentered,
              {
                backgroundColor: c.surface,
                borderColor: c.border,
              },
              elevation(c, 'xl'),
            ]}
          >
            <View style={[styles.dialogHeader, { borderBottomColor: c.borderSubtle }]}>
              <AppText style={[styles.dialogTitle, { color: c.text }]} numberOfLines={1}>
                {label || placeholder || copy.placeholder}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.close}
                onPress={() => setOpen(false)}
                style={styles.closeIconBtn}
              >
                <MaterialIcons name="close" size={20} color={c.textMuted} />
              </Pressable>
            </View>

            <View style={styles.calendarBody}>
              <AppCalendarGrid
                viewYear={viewYear}
                viewMonth={viewMonth}
                onChangeView={(y, m) => {
                  setViewYear(y);
                  setViewMonth(m);
                }}
                mode="single"
                selectedDate={normalizedValue}
                minDate={effectiveMin}
                maxDate={effectiveMax}
                onSelectDay={(ymd) => {
                  onChange(ymd);
                  setOpen(false);
                }}
              />
            </View>

            <View style={[styles.dialogFooter, { borderTopColor: c.borderSubtle }]}>
              <AppButton title={copy.today} variant="secondary" size="sm" onPress={handlePickToday} />
              <View style={styles.footerEnd}>
                {(clearable ?? !required) && normalizedValue ? (
                  <AppButton
                    title={copy.clear}
                    variant="ghost"
                    size="sm"
                    onPress={() => {
                      onChange('');
                      setOpen(false);
                    }}
                  />
                ) : null}
                <AppButton title={copy.close} variant="outline" size="sm" onPress={() => setOpen(false)} />
              </View>
            </View>
          </View>
        </RtlModalRoot>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  fieldWrap: {
    gap: 6,
  },
  labelRow: {
    ...flexRow,
    alignItems: 'center',
    gap: 3,
  },
  labelText: {
    ...textStart,
    fontSize: typography.label,
    fontFamily: fonts.medium,
    fontWeight: '600',
  },
  triggerShell: {
    ...flexRow,
    alignItems: 'center',
    minHeight: 42,
    borderWidth: 1,
    borderRadius: radius.input,
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
  },
  triggerMain: {
    ...flexRow,
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  triggerText: {
    ...textStart,
    flex: 1,
    fontSize: typography.body,
  },
  isoHint: {
    fontSize: typography.caption,
    fontFamily: fonts.regular,
    fontVariant: ['tabular-nums'],
  },
  clearBtn: {
    width: 26,
    height: 26,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    ...textStart,
    fontSize: typography.tiny,
  },
  modalRoot: {
    flex: 1,
    zIndex: 1200,
  },
  modalRootCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalRootBottom: {
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1,
  },
  dialogCard: {
    position: 'relative',
    zIndex: 2,
    borderWidth: 1,
    overflow: 'hidden',
  },
  dialogCentered: {
    width: '100%',
    maxWidth: 368,
    borderRadius: radius.xxl,
  },
  dialogBottom: {
    width: '100%',
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
  },
  dialogHeader: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  dialogTitle: {
    ...textStart,
    flex: 1,
    fontSize: typography.cardTitle,
    fontFamily: fonts.bold,
  },
  closeIconBtn: {
    width: 32,
    height: 32,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarBody: {
    padding: spacing.lg,
  },
  dialogFooter: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    gap: spacing.sm,
  },
  footerEnd: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs,
  },
});
