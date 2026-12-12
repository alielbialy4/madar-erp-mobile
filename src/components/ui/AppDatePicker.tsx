import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppIcon } from './AppIcon';
import { AppText } from './AppText';
import { AppButton } from './AppButton';
import { AppCalendarGrid } from './AppCalendarGrid';
import { RtlModalRoot } from '@/components/layout/RtlModalRoot';
import { useColors } from '@/hooks/useColors';
import { useSurface } from '@/providers/SurfaceContext';
import { useLocaleStore } from '@/store/localeStore';
import { elevation } from '@/constants/elevation';
import { fonts } from '@/constants/fonts';
import { controlHeight, radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { flexRow, textStart } from '@/constants/layout';
import { haptics } from '@/utils/haptics';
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
  const s = useSurface();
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

  useEffect(() => {
    if (!open || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [open]);

  const openPicker = () => {
    if (disabled) return;
    haptics.selection();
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
    haptics.selection();
    onChange(t);
    setOpen(false);
  };

  return (
    <View style={styles.fieldWrap}>
      {label ? (
        <View style={styles.labelRow}>
          <AppText style={[styles.labelText, { color: c.text }]}>{label}</AppText>
          {required ? (
            <AppText translate={false} style={{ color: c.danger, fontSize: typography.label, fontFamily: fonts.bold }}>
              *
            </AppText>
          ) : null}
        </View>
      ) : null}

      <View
        style={[
          styles.triggerShell,
          {
            backgroundColor: disabled ? (s.isDark ? s.pressedBg : c.surfaceMuted) : s.inputBg,
            borderColor: error
              ? s.danger
              : open
                ? c.focusRing
                : normalizedValue
                  ? s.isDark
                    ? c.surfaceNavyAccent
                    : c.softPrimaryBorder
                  : s.inputBorder,
            opacity: disabled ? 0.6 : 1,
          },
          open && { borderWidth: 1.5 },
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
          <AppIcon name="calendar-month" size={17} color={normalizedValue ? s.iconAccent : s.iconMuted} />
          <AppText
            numberOfLines={1}
            style={[
              styles.triggerText,
              {
                color: normalizedValue ? s.text : s.inputPlaceholder,
                fontFamily: normalizedValue ? fonts.bold : fonts.medium,
              },
            ]}
          >
            {formattedDisplay || placeholder || copy.placeholder}
          </AppText>
        </Pressable>

        {canClear ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.clear}
            hitSlop={8}
            onPress={() => {
              haptics.selection();
              onChange('');
            }}
            style={({ pressed }) => [
              styles.clearBtn,
              pressed && { backgroundColor: s.pressedBg },
            ]}
          >
            <AppIcon name="close" size={14} color={s.iconMuted} />
          </Pressable>
        ) : null}
      </View>

      {error ? <AppText style={[styles.errorText, { color: s.danger }]}>{error}</AppText> : null}

      <Modal visible={open} transparent animationType="none" onRequestClose={() => setOpen(false)}>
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
            <View
              style={[
                styles.dialogHeader,
                {
                  backgroundColor: c.surfaceSignature,
                  borderBottomColor: c.surfaceSignatureBorder,
                },
              ]}
            >
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <AppText style={[styles.dialogTitle, { color: c.surfaceSignatureFg }]} numberOfLines={1}>
                  {label || placeholder || copy.placeholder}
                </AppText>
                <AppText
                  style={{
                    ...textStart,
                    fontSize: typography.tiny,
                    fontFamily: normalizedValue ? fonts.bold : fonts.medium,
                    color: normalizedValue ? c.surfaceNavyAccent : c.surfaceSignatureMuted,
                  }}
                  numberOfLines={1}
                >
                  {formattedDisplay || copy.placeholder}
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.close}
                onPress={() => setOpen(false)}
                style={[styles.closeIconBtn, { backgroundColor: c.surfaceNavyElevated, borderColor: c.surfaceNavyBorder }]}
              >
                <AppIcon name="close" size={16} color={c.surfaceSignatureFg} />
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
                    variant="secondary"
                    size="sm"
                    onPress={() => {
                      onChange('');
                      setOpen(false);
                    }}
                  />
                ) : null}
                <AppButton title={copy.close} variant="secondary" size="sm" onPress={() => setOpen(false)} />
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
    fontSize: typography.controlLabel,
    fontFamily: fonts.bold,
  },
  triggerShell: {
    ...flexRow,
    alignItems: 'center',
    minHeight: controlHeight.input,
    borderWidth: 1,
    borderRadius: radius.input,
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
  },
  triggerMain: {
    ...flexRow,
    flex: 1,
    minWidth: 0,
    minHeight: controlHeight.input - 2,
    alignItems: 'center',
    gap: spacing.sm,
  },
  triggerText: {
    ...textStart,
    flex: 1,
    fontSize: typography.body,
  },
  isoHint: {
    fontSize: typography.caption,
  },
  clearBtn: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    ...textStart,
    fontSize: typography.tiny,
    fontFamily: fonts.medium,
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
    maxWidth: 380,
    borderRadius: radius.feature,
  },
  dialogBottom: {
    width: '100%',
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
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
    width: 34,
    height: 34,
    borderRadius: radius.control,
    borderWidth: 1,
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
