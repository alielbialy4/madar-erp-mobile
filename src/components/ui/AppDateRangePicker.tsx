import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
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
  formatCalendarDateLabel,
  getDateRangePresets,
  normalizeDateRange,
  normalizeYmd,
  parsePlainYmd,
} from '@/utils/dateLocal';

export type AppDateRangePickerProps = {
  fromDate: string;
  toDate: string;
  onChangeFrom: (value: string) => void;
  onChangeTo: (value: string) => void;
  onChangeRange?: (range: { from: string; to: string }) => void;
  onApplyRange?: (from: string, to: string) => void;
  title?: string;
  fromLabel?: string;
  toLabel?: string;
  placeholder?: string;
  hideTitle?: boolean;
  clearable?: boolean;
  disabled?: boolean;
  includeAllTimePreset?: boolean;
  allTime?: boolean;
  onSelectAllTime?: () => void;
};

export function AppDateRangePicker({
  fromDate,
  toDate,
  onChangeFrom,
  onChangeTo,
  onChangeRange,
  onApplyRange,
  title,
  fromLabel,
  toLabel,
  placeholder,
  hideTitle = false,
  clearable = true,
  disabled = false,
  includeAllTimePreset = false,
  allTime = false,
  onSelectAllTime,
}: AppDateRangePickerProps) {
  const c = useColors();
  const s = useSurface();
  const language = useLocaleStore((s) => s.language);
  const { width } = useWindowDimensions();
  const isTabletModal = width >= 700;

  const normalized = useMemo(() => normalizeDateRange(fromDate, toDate), [fromDate, toDate]);
  const presets = useMemo(() => getDateRangePresets(language), [language]);

  const copy = useMemo(() => {
    if (language === 'en') {
      return {
        defaultTitle: 'Date Range',
        from: 'From',
        to: 'To',
        placeholder: 'Select date range',
        allTime: 'All time',
        clear: 'Clear',
        cancel: 'Cancel',
        apply: 'Apply',
        presets: 'Quick presets',
        pickEndHint: 'Select end date',
      };
    }
    if (language === 'fr') {
      return {
        defaultTitle: 'Période',
        from: 'Du',
        to: 'Au',
        placeholder: 'Choisir une période',
        allTime: 'Toute la période',
        clear: 'Effacer',
        cancel: 'Annuler',
        apply: 'Appliquer',
        presets: 'Raccourcis',
        pickEndHint: 'Sélectionnez la date de fin',
      };
    }
    return {
      defaultTitle: 'الفترة الزمنية',
      from: 'من',
      to: 'إلى',
      placeholder: 'اختر الفترة الزمنية',
      allTime: 'كل الأوقات',
      clear: 'مسح',
      cancel: 'إلغاء',
      apply: 'تطبيق',
      presets: 'فترات سريعة',
      pickEndHint: 'اختر تاريخ النهاية',
    };
  }, [language]);

  const resolvedTitle = title !== undefined ? title : copy.defaultTitle;
  const resolvedFromLabel = fromLabel || copy.from;
  const resolvedToLabel = toLabel || copy.to;

  const [open, setOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState(normalized.from);
  const [draftTo, setDraftTo] = useState(normalized.to);
  const [selectingStep, setSelectingStep] = useState<'start' | 'end'>('start');
  const [viewYear, setViewYear] = useState(() => parsePlainYmd(normalized.to || normalized.from)?.year ?? new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(() => parsePlainYmd(normalized.to || normalized.from)?.month ?? (new Date().getMonth() + 1));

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

  const commitRange = (nextFrom: string, nextTo: string) => {
    const clean = normalizeDateRange(nextFrom, nextTo);
    if (onApplyRange) {
      onApplyRange(clean.from, clean.to);
    } else if (onChangeRange) {
      onChangeRange(clean);
    } else {
      onChangeFrom(clean.from);
      onChangeTo(clean.to);
    }
  };

  const openModal = () => {
    if (disabled) return;
    haptics.selection();
    setDraftFrom(normalized.from);
    setDraftTo(normalized.to);
    setSelectingStep('start');
    const anchor = parsePlainYmd(normalized.from || normalized.to);
    const now = new Date();
    setViewYear(anchor?.year ?? now.getFullYear());
    setViewMonth(anchor?.month ?? (now.getMonth() + 1));
    setOpen(true);
  };

  const handleDayTap = (ymd: string) => {
    if (selectingStep === 'start' || !draftFrom || (draftFrom && draftTo)) {
      setDraftFrom(ymd);
      setDraftTo('');
      setSelectingStep('end');
      return;
    }
    if (ymd < draftFrom) {
      setDraftTo(draftFrom);
      setDraftFrom(ymd);
    } else {
      setDraftTo(ymd);
    }
    setSelectingStep('start');
  };

  const handleApply = () => {
    haptics.confirm();
    const finalFrom = normalizeYmd(draftFrom);
    const finalTo = normalizeYmd(draftTo) || finalFrom;
    commitRange(finalFrom, finalTo);
    setOpen(false);
  };

  const handlePreset = (from: string, to: string) => {
    haptics.selection();
    setDraftFrom(from);
    setDraftTo(to);
    setSelectingStep('start');
    commitRange(from, to);
    setOpen(false);
  };

  const activePreset = useMemo(() => {
    if (allTime) return copy.allTime;
    if (!normalized.from || !normalized.to) return null;
    return presets.find((p) => p.from === normalized.from && p.to === normalized.to)?.label ?? null;
  }, [allTime, copy.allTime, normalized.from, normalized.to, presets]);

  const formatDayMonthOnly = useCallback(
    (ymd: string) => {
      const parsed = parsePlainYmd(ymd);
      if (!parsed) return formatCalendarDateLabel(ymd, language);
      const locale = language === 'fr' ? 'fr-FR' : language === 'en' ? 'en-US' : 'ar-EG-u-nu-latn';
      const d = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day, 12, 0, 0));
      return new Intl.DateTimeFormat(locale, {
        timeZone: 'UTC',
        month: 'short',
        day: 'numeric',
      }).format(d);
    },
    [language],
  );

  const summaryText = useMemo(() => {
    if (allTime) return copy.allTime;
    if (normalized.from && normalized.to) {
      if (normalized.from === normalized.to) {
        return formatCalendarDateLabel(normalized.from, language);
      }
      if (normalized.from.slice(0, 4) === normalized.to.slice(0, 4)) {
        return `${formatDayMonthOnly(normalized.from)} — ${formatCalendarDateLabel(normalized.to, language)}`;
      }
      return `${formatCalendarDateLabel(normalized.from, language)} — ${formatCalendarDateLabel(normalized.to, language)}`;
    }
    if (normalized.from) return `${resolvedFromLabel}: ${formatCalendarDateLabel(normalized.from, language)}`;
    if (normalized.to) return `${resolvedToLabel}: ${formatCalendarDateLabel(normalized.to, language)}`;
    return '';
  }, [allTime, copy.allTime, formatDayMonthOnly, language, normalized.from, normalized.to, resolvedFromLabel, resolvedToLabel]);

  const hasValue = !allTime && Boolean(normalized.from || normalized.to);

  return (
    <View style={styles.root}>
      {!hideTitle && resolvedTitle ? (
        <AppText style={[styles.labelText, { color: s.text }]}>{resolvedTitle}</AppText>
      ) : null}

      <View
        style={[
          styles.triggerShell,
          {
            backgroundColor: disabled ? (s.isDark ? s.pressedBg : c.surfaceMuted) : s.inputBg,
            borderColor: open
              ? c.focusRing
              : hasValue || allTime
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
          accessibilityLabel={summaryText || placeholder || copy.placeholder}
          accessibilityState={{ disabled, expanded: open }}
          disabled={disabled}
          onPress={openModal}
          style={styles.triggerMain}
        >
          <AppIcon
            name="date-range"
            size={17}
            color={hasValue || allTime ? s.iconAccent : s.iconMuted}
          />
          <AppText
            numberOfLines={1}
            style={[
              styles.triggerText,
              {
                color: summaryText ? s.text : s.inputPlaceholder,
                fontFamily: summaryText ? fonts.bold : fonts.medium,
              },
            ]}
          >
            {summaryText || placeholder || copy.placeholder}
          </AppText>
          {activePreset && width >= 400 ? (
            <View
              style={[
                styles.presetTag,
                {
                  backgroundColor: s.softInfoBg,
                  borderColor: s.softInfoBorder,
                },
              ]}
            >
              <AppText style={[styles.presetTagText, { color: s.softInfoFg }]}>{activePreset}</AppText>
            </View>
          ) : null}
        </Pressable>

        {clearable && hasValue && !disabled ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.clear}
            hitSlop={8}
            onPress={() => {
              haptics.selection();
              commitRange('', '');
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

      <Modal visible={open} transparent animationType="none" onRequestClose={() => setOpen(false)}>
        <RtlModalRoot style={StyleSheet.flatten([styles.modalRoot, isTabletModal ? styles.modalCenter : styles.modalBottom])}>
          <Pressable style={[styles.backdrop, { backgroundColor: c.overlay }]} onPress={() => setOpen(false)} />
          <View
            style={[
              styles.dialogCard,
              isTabletModal ? styles.dialogTablet : styles.dialogPhone,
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
              <View style={{ flex: 1, gap: 4 }}>
                <AppText style={[styles.dialogTitle, { color: c.surfaceSignatureFg }]}>
                  {resolvedTitle || copy.defaultTitle}
                </AppText>
                <View style={{ ...flexRow, alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' }}>
                  {draftFrom ? (
                    <>
                      <View
                        style={[
                          styles.draftChip,
                          { backgroundColor: c.surfaceNavy, borderColor: c.surfaceNavyBorder },
                        ]}
                      >
                        <AppText style={[styles.rangeDraftText, { color: c.surfaceNavyMutedFg }]}>
                          {`${resolvedFromLabel}:`}
                        </AppText>
                        <AppText style={[styles.rangeDraftText, { color: c.surfaceNavyFg, fontFamily: fonts.bold }]}>
                          {formatCalendarDateLabel(draftFrom, language)}
                        </AppText>
                      </View>
                      <AppText translate={false} style={[styles.rangeDraftText, { color: c.surfaceNavyAccent }]}>
                        {language === 'ar' ? '←' : '→'}
                      </AppText>
                      <View
                        style={[
                          styles.draftChip,
                          {
                            backgroundColor: draftTo ? c.surfaceNavy : c.primary,
                            borderColor: draftTo ? c.surfaceNavyBorder : c.primary,
                          },
                        ]}
                      >
                        <AppText
                          style={[
                            styles.rangeDraftText,
                            { color: draftTo ? c.surfaceNavyMutedFg : c.primaryForeground },
                          ]}
                        >
                          {`${resolvedToLabel}:`}
                        </AppText>
                        {draftTo ? (
                          <AppText style={[styles.rangeDraftText, { color: c.surfaceNavyFg, fontFamily: fonts.bold }]}>
                            {formatCalendarDateLabel(draftTo, language)}
                          </AppText>
                        ) : (
                          <AppText
                            style={[
                              styles.rangeDraftText,
                              { color: c.primaryForeground, fontFamily: fonts.bold },
                            ]}
                          >
                            {copy.pickEndHint}
                          </AppText>
                        )}
                      </View>
                    </>
                  ) : (
                    <AppText style={[styles.rangeDraftText, { color: c.surfaceSignatureMuted }]}>
                      {copy.placeholder}
                    </AppText>
                  )}
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.cancel}
                onPress={() => setOpen(false)}
                style={[styles.closeBtn, { backgroundColor: c.surfaceNavyElevated, borderColor: c.surfaceNavyBorder }]}
              >
                <AppIcon name="close" size={16} color={c.surfaceSignatureFg} />
              </Pressable>
            </View>

            <View style={isTabletModal ? styles.bodySplit : styles.bodyStack}>
              <View
                style={[
                  isTabletModal ? styles.presetsRail : styles.presetsStrip,
                  { borderColor: c.borderSubtle, backgroundColor: c.surfaceMuted },
                ]}
              >
                <ScrollView
                  horizontal={!isTabletModal}
                  showsHorizontalScrollIndicator={false}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={isTabletModal ? styles.presetsRailInner : styles.presetsStripInner}
                >
                  {includeAllTimePreset && onSelectAllTime ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        haptics.selection();
                        onSelectAllTime();
                        setOpen(false);
                      }}
                      style={[
                        styles.presetBtn,
                        {
                          backgroundColor: allTime ? c.accent : c.surface,
                          borderColor: allTime ? c.accent : c.border,
                        },
                      ]}
                    >
                      <AppText
                        style={{
                          fontSize: typography.tiny,
                          fontFamily: allTime ? fonts.bold : fonts.medium,
                          color: allTime ? c.onPrimary : c.text,
                        }}
                      >
                        {copy.allTime}
                      </AppText>
                    </Pressable>
                  ) : null}

                  {presets.map((p) => {
                    const isMatched = !allTime && draftFrom === p.from && draftTo === p.to;
                    return (
                      <Pressable
                        key={p.id}
                        accessibilityRole="button"
                        onPress={() => handlePreset(p.from, p.to)}
                        style={[
                          styles.presetBtn,
                          {
                            backgroundColor: isMatched ? c.accent : c.surface,
                            borderColor: isMatched ? c.accent : c.border,
                          },
                        ]}
                      >
                        <AppText
                          style={{
                            fontSize: typography.tiny,
                            fontFamily: isMatched ? fonts.bold : fonts.medium,
                            color: isMatched ? c.onPrimary : c.text,
                          }}
                        >
                          {p.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              <View style={styles.calendarPane}>
                <AppCalendarGrid
                  viewYear={viewYear}
                  viewMonth={viewMonth}
                  onChangeView={(y, m) => {
                    setViewYear(y);
                    setViewMonth(m);
                  }}
                  mode="range"
                  rangeFrom={draftFrom}
                  rangeTo={draftTo}
                  onSelectDay={handleDayTap}
                />
              </View>
            </View>

            <View style={[styles.dialogFooter, { borderTopColor: c.borderSubtle }]}>
              <View style={styles.footerGroup}>
                {clearable && (draftFrom || draftTo) ? (
                  <AppButton
                    title={copy.clear}
                    variant="secondary"
                    size="sm"
                    onPress={() => {
                      setDraftFrom('');
                      setDraftTo('');
                      commitRange('', '');
                      setOpen(false);
                    }}
                  />
                ) : null}
              </View>
              <View style={styles.footerGroup}>
                <AppButton title={copy.cancel} variant="secondary" size="sm" onPress={() => setOpen(false)} />
                <AppButton
                  title={copy.apply}
                  variant="primary"
                  size="sm"
                  disabled={!draftFrom && !clearable}
                  onPress={handleApply}
                />
              </View>
            </View>
          </View>
        </RtlModalRoot>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 6,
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
    fontVariant: ['tabular-nums'],
  },
  presetTag: {
    borderRadius: radius.badge,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  presetTagText: {
    fontSize: typography.micro,
    fontFamily: fonts.bold,
  },
  clearBtn: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalRoot: {
    flex: 1,
    zIndex: 1200,
  },
  modalCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalBottom: {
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
  dialogTablet: {
    width: '100%',
    maxWidth: 648,
    borderRadius: radius.feature,
  },
  dialogPhone: {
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
    gap: spacing.sm,
  },
  dialogTitle: {
    ...textStart,
    fontSize: typography.cardTitle,
    fontFamily: fonts.bold,
  },
  rangeDraftText: {
    ...textStart,
    fontSize: typography.tiny,
    fontVariant: ['tabular-nums'],
  },
  draftChip: {
    ...flexRow,
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.control,
    borderWidth: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodySplit: {
    ...flexRow,
    alignItems: 'stretch',
  },
  bodyStack: {
    flexDirection: 'column',
  },
  presetsRail: {
    width: 180,
    borderEndWidth: 1,
    padding: spacing.md,
  },
  presetsStrip: {
    borderBottomWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  presetsRailInner: {
    gap: spacing.xs,
  },
  presetsStripInner: {
    ...flexRow,
    gap: spacing.xs,
  },
  presetBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.control,
    borderWidth: 1,
    justifyContent: 'center',
  },
  calendarPane: {
    flex: 1,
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
  footerGroup: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
});
