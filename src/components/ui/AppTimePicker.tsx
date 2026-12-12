import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppBottomSheet } from '@/components/layout/AppBottomSheet';
import { AppButton } from './AppButton';
import { AppIcon } from './AppIcon';
import { AppText } from './AppText';
import { useColors } from '@/hooks/useColors';
import { useSurface } from '@/providers/SurfaceContext';
import { useLocaleStore } from '@/store/localeStore';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { controlHeight, radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { haptics } from '@/utils/haptics';

export type AppTimePickerProps = {
  label?: string;
  /** 24-hour "HH:mm" string */
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  required?: boolean;
  disabled?: boolean;
  clearable?: boolean;
  minuteStep?: 1 | 5 | 15;
};

function parseHm(raw: string): { hour: number; minute: number } | null {
  const match = /^(\d{1,2}):(\d{2})/.exec((raw || '').trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return { hour: h, minute: m };
}

function formatHm(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

const SLOT_HEIGHT = 40;
const SLOT_GAP = 4;
const SLOT_STRIDE = SLOT_HEIGHT + SLOT_GAP;

export function AppTimePicker({
  label,
  value,
  onChange,
  placeholder,
  error,
  required,
  disabled = false,
  clearable,
  minuteStep = 5,
}: AppTimePickerProps) {
  const c = useColors();
  const s = useSurface();
  const language = useLocaleStore((s) => s.language);
  const parsed = useMemo(() => parseHm(value), [value]);
  const normalizedValue = parsed ? formatHm(parsed.hour, parsed.minute) : '';
  const canClear = (clearable ?? !required) && Boolean(normalizedValue) && !disabled;

  const copy = useMemo(() => {
    if (language === 'fr') {
      return {
        placeholder: 'Choisir une heure',
        hour: 'Heure',
        minute: 'Minute',
        now: 'Maintenant',
        clear: 'Effacer',
        cancel: 'Annuler',
        apply: 'Appliquer',
      };
    }
    if (language === 'en') {
      return {
        placeholder: 'Select time',
        hour: 'Hour',
        minute: 'Minute',
        now: 'Now',
        clear: 'Clear',
        cancel: 'Cancel',
        apply: 'Apply',
      };
    }
    return {
      placeholder: 'اختر الوقت',
      hour: 'الساعة',
      minute: 'الدقيقة',
      now: 'الآن',
      clear: 'مسح',
      cancel: 'إلغاء',
      apply: 'تطبيق',
    };
  }, [language]);

  const [open, setOpen] = useState(false);
  const [draftHour, setDraftHour] = useState(parsed?.hour ?? 9);
  const [draftMinute, setDraftMinute] = useState(parsed?.minute ?? 0);
  const hourScrollRef = useRef<ScrollView>(null);
  const minuteScrollRef = useRef<ScrollView>(null);

  const hours = useMemo(() => Array.from({ length: 24 }, (_, i) => i), []);
  const minutes = useMemo(() => {
    const list: number[] = [];
    for (let m = 0; m < 60; m += minuteStep) list.push(m);
    if (!list.includes(draftMinute)) {
      list.push(draftMinute);
      list.sort((a, b) => a - b);
    }
    return list;
  }, [draftMinute, minuteStep]);

  const openSheet = () => {
    if (disabled) return;
    haptics.selection();
    const now = new Date();
    setDraftHour(parsed?.hour ?? now.getHours());
    setDraftMinute(parsed?.minute ?? Math.floor(now.getMinutes() / minuteStep) * minuteStep);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const hIdx = Math.max(0, hours.indexOf(draftHour));
    const mIdx = Math.max(0, minutes.indexOf(draftMinute));
    const timer = setTimeout(() => {
      hourScrollRef.current?.scrollTo({ y: Math.max(0, hIdx * SLOT_STRIDE - 80), animated: false });
      minuteScrollRef.current?.scrollTo({ y: Math.max(0, mIdx * SLOT_STRIDE - 80), animated: false });
    }, 35);
    return () => clearTimeout(timer);
    // Only center on initial sheet open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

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
          accessibilityLabel={label ?? (normalizedValue || copy.placeholder)}
          disabled={disabled}
          onPress={openSheet}
          style={styles.triggerMain}
        >
          <AppIcon name="clock" size={17} color={normalizedValue ? s.iconAccent : s.iconMuted} />
          <AppText
            numeric={Boolean(normalizedValue)}
            style={[
              styles.triggerText,
              {
                color: normalizedValue ? s.text : s.inputPlaceholder,
                fontFamily: normalizedValue ? fonts.bold : fonts.medium,
              },
            ]}
          >
            {normalizedValue || placeholder || copy.placeholder}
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
            style={({ pressed }) => [styles.clearBtn, pressed && { backgroundColor: s.pressedBg }]}
          >
            <AppIcon name="close" size={14} color={s.iconMuted} />
          </Pressable>
        ) : null}
      </View>

      {error ? <AppText style={[styles.errorText, { color: s.danger }]}>{error}</AppText> : null}

      <AppBottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={label || placeholder || copy.placeholder}
        size="compact"
        scrollable={false}
        footer={
          <View style={styles.footerRow}>
            <AppButton
              title={copy.now}
              variant="secondary"
              size="sm"
              onPress={() => {
                const now = new Date();
                haptics.selection();
                const next = formatHm(now.getHours(), now.getMinutes());
                onChange(next);
                setOpen(false);
              }}
            />
            <View style={styles.footerEnd}>
              {canClear ? (
                <AppButton
                  title={copy.clear}
                  variant="secondary"
                  size="sm"
                  onPress={() => {
                    haptics.selection();
                    onChange('');
                    setOpen(false);
                  }}
                />
              ) : null}
              <AppButton title={copy.cancel} variant="secondary" size="sm" onPress={() => setOpen(false)} />
              <AppButton
                title={copy.apply}
                variant="primary"
                size="sm"
                onPress={() => {
                  haptics.confirm();
                  onChange(formatHm(draftHour, draftMinute));
                  setOpen(false);
                }}
              />
            </View>
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <View
            style={[
              styles.digitalDisplay,
              { backgroundColor: c.surfaceSignature, borderColor: c.surfaceSignatureBorder },
            ]}
          >
            <AppIcon name="clock" size={18} color={c.surfaceNavyAccent} weight="duotone" />
            <AppText
              numeric
              translate={false}
              style={[styles.digitalTimeText, { color: c.surfaceSignatureFg }]}
            >
              {`\u2066${String(draftHour).padStart(2, '0')} : ${String(draftMinute).padStart(2, '0')}\u2069`}
            </AppText>
          </View>

          <View style={styles.columns}>
            <View style={styles.column}>
              <AppText style={[styles.colHeader, { color: c.textMuted }]}>{copy.hour}</AppText>
              <ScrollView
                ref={hourScrollRef}
                style={styles.colScroll}
                contentContainerStyle={styles.colContent}
                showsVerticalScrollIndicator={false}
              >
              {hours.map((h) => {
                const selected = h === draftHour;
                return (
                  <Pressable
                    key={`h-${h}`}
                    onPress={() => {
                      haptics.selection();
                      setDraftHour(h);
                    }}
                    style={[
                      styles.slotBtn,
                      {
                        backgroundColor: selected ? c.primary : c.surfaceMuted,
                        borderColor: selected ? c.primary : c.borderSubtle,
                      },
                    ]}
                  >
                    <AppText
                      numeric
                      translate={false}
                      style={{
                        color: selected ? c.primaryForeground : c.text,
                        fontWeight: selected ? '700' : '500',
                        fontSize: typography.body,
                      }}
                    >
                      {String(h).padStart(2, '0')}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

            <View style={styles.column}>
              <AppText style={[styles.colHeader, { color: c.textMuted }]}>{copy.minute}</AppText>
              <ScrollView
                ref={minuteScrollRef}
                style={styles.colScroll}
                contentContainerStyle={styles.colContent}
                showsVerticalScrollIndicator={false}
              >
              {minutes.map((m) => {
                const selected = m === draftMinute;
                return (
                  <Pressable
                    key={`m-${m}`}
                    onPress={() => {
                      haptics.selection();
                      setDraftMinute(m);
                    }}
                    style={[
                      styles.slotBtn,
                      {
                        backgroundColor: selected ? c.primary : c.surfaceMuted,
                        borderColor: selected ? c.primary : c.borderSubtle,
                      },
                    ]}
                  >
                    <AppText
                      numeric
                      translate={false}
                      style={{
                        color: selected ? c.primaryForeground : c.text,
                        fontWeight: selected ? '700' : '500',
                        fontSize: typography.body,
                      }}
                    >
                      {String(m).padStart(2, '0')}
                    </AppText>
                  </Pressable>
                );
              })}
              </ScrollView>
            </View>
          </View>
        </View>
      </AppBottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  fieldWrap: { gap: 6 },
  labelRow: { ...flexRow, alignItems: 'center', gap: 3 },
  labelText: { ...textStart, fontSize: typography.controlLabel, fontFamily: fonts.bold },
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
  triggerText: { ...textStart, flex: 1, fontSize: typography.body },
  clearBtn: { width: 28, height: 28, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  errorText: { ...textStart, fontSize: typography.tiny, fontFamily: fonts.medium },
  digitalDisplay: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.control,
    borderWidth: 1,
    alignSelf: 'center',
  },
  digitalTimeText: {
    fontSize: typography.sectionTitle,
    fontFamily: fonts.bold,
    fontVariant: ['tabular-nums'],
    writingDirection: 'ltr',
  },
  columns: { ...flexRow, gap: spacing.md, maxHeight: 236 },
  column: { flex: 1, gap: spacing.xs },
  colHeader: { fontSize: typography.caption, fontFamily: fonts.bold, textAlign: 'center' },
  colScroll: { maxHeight: 204 },
  colContent: { gap: SLOT_GAP, paddingBottom: spacing.xs },
  slotBtn: {
    height: SLOT_HEIGHT,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerRow: { ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  footerEnd: { ...flexRow, alignItems: 'center', gap: spacing.xs + 2 },
});
