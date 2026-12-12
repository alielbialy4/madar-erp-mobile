import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppIcon } from './AppIcon';
import { AppText } from './AppText';
import { useColors } from '@/hooks/useColors';
import { useSurface } from '@/providers/SurfaceContext';
import { useLocaleStore } from '@/store/localeStore';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { flexRow } from '@/constants/layout';
import { haptics } from '@/utils/haptics';
import {
  addMonthsPlain,
  daysInMonth,
  formatPlainYmd,
  getMonthName,
  getWeekdayLabels,
  todayLocalDateString,
} from '@/utils/dateLocal';

export type CalendarGridProps = {
  viewYear: number;
  viewMonth: number; // 1..12
  onChangeView: (year: number, month: number) => void;
  mode: 'single' | 'range';
  selectedDate?: string;
  rangeFrom?: string;
  rangeTo?: string;
  minDate?: string;
  maxDate?: string;
  onSelectDay: (ymd: string) => void;
};

type DayCell = {
  ymd: string;
  day: number;
  inCurrentMonth: boolean;
};

function buildCalendarCells(year: number, month: number): DayCell[] {
  const firstDayDow = new Date(year, month - 1, 1).getDay(); // 0=Sun..6=Sat
  const currentDays = daysInMonth(year, month);
  const prev = addMonthsPlain(year, month, -1);
  const prevDays = daysInMonth(prev.year, prev.month);
  const next = addMonthsPlain(year, month, 1);

  const cells: DayCell[] = [];
  for (let i = firstDayDow - 1; i >= 0; i -= 1) {
    const d = prevDays - i;
    cells.push({
      ymd: formatPlainYmd({ year: prev.year, month: prev.month, day: d }),
      day: d,
      inCurrentMonth: false,
    });
  }
  for (let d = 1; d <= currentDays; d += 1) {
    cells.push({
      ymd: formatPlainYmd({ year, month, day: d }),
      day: d,
      inCurrentMonth: true,
    });
  }
  let nextDay = 1;
  while (cells.length < 42) {
    cells.push({
      ymd: formatPlainYmd({ year: next.year, month: next.month, day: nextDay }),
      day: nextDay,
      inCurrentMonth: false,
    });
    nextDay += 1;
  }
  return cells;
}

export function AppCalendarGrid({
  viewYear,
  viewMonth,
  onChangeView,
  mode,
  selectedDate = '',
  rangeFrom = '',
  rangeTo = '',
  minDate,
  maxDate,
  onSelectDay,
}: CalendarGridProps) {
  const c = useColors();
  const s = useSurface();
  const language = useLocaleStore((s) => s.language);
  const isRtl = language === 'ar';
  const [pickerOpen, setPickerOpen] = useState(false);

  const today = useMemo(() => todayLocalDateString(), []);
  const weekdays = useMemo(() => getWeekdayLabels(language), [language]);
  const cells = useMemo(() => buildCalendarCells(viewYear, viewMonth), [viewYear, viewMonth]);

  const years = useMemo(() => {
    const currentY = new Date().getFullYear();
    const list: number[] = [];
    for (let y = currentY + 6; y >= currentY - 70; y -= 1) {
      list.push(y);
    }
    return list;
  }, []);

  const rows = useMemo(() => {
    const out: DayCell[][] = [];
    for (let r = 0; r < 6; r += 1) {
      out.push(cells.slice(r * 7, r * 7 + 7));
    }
    return out;
  }, [cells]);

  const stepMonth = (delta: number) => {
    haptics.selection();
    const next = addMonthsPlain(viewYear, viewMonth, delta);
    onChangeView(next.year, next.month);
  };

  const prevIcon = isRtl ? 'chevron-right' : 'chevron-left';
  const nextIcon = isRtl ? 'chevron-left' : 'chevron-right';
  const prevMonthLabel =
    language === 'fr' ? 'Mois précédent' : language === 'en' ? 'Previous month' : 'الشهر السابق';
  const nextMonthLabel =
    language === 'fr' ? 'Mois suivant' : language === 'en' ? 'Next month' : 'الشهر التالي';
  const hasCompleteMultiDayRange =
    mode === 'range' && Boolean(rangeFrom && rangeTo && rangeFrom !== rangeTo);

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={prevMonthLabel}
          onPress={() => stepMonth(-1)}
          style={({ pressed }) => [
            styles.navBtn,
            { borderColor: c.border, backgroundColor: pressed ? c.surfaceHover : c.surface },
          ]}
        >
          <AppIcon name={prevIcon} size={17} color={c.text} weight="bold" />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            haptics.selection();
            setPickerOpen((v) => !v);
          }}
          style={({ pressed }) => [
            styles.captionBtn,
            {
              backgroundColor: pickerOpen ? c.softPrimary : pressed ? c.surfaceMuted : 'transparent',
              borderColor: pickerOpen ? c.softPrimaryBorder : 'transparent',
            },
          ]}
        >
          <AppText style={[styles.captionText, { color: pickerOpen ? c.accent : c.text }]}>
            {getMonthName(viewMonth, language)}{' '}
            <AppText numeric translate={false} style={[styles.captionText, { color: pickerOpen ? c.accent : c.text }]}>
              {String(viewYear)}
            </AppText>
          </AppText>
          <AppIcon
            name={pickerOpen ? 'expand-less' : 'expand-more'}
            size={15}
            color={pickerOpen ? c.accent : c.textMuted}
          />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={nextMonthLabel}
          onPress={() => stepMonth(1)}
          style={({ pressed }) => [
            styles.navBtn,
            { borderColor: c.border, backgroundColor: pressed ? c.surfaceHover : c.surface },
          ]}
        >
          <AppIcon name={nextIcon} size={17} color={c.text} weight="bold" />
        </Pressable>
      </View>

      {pickerOpen ? (
        <View style={[styles.monthYearPanel, { borderColor: c.borderSubtle, backgroundColor: c.surfaceMuted }]}>
          <View style={styles.monthGrid}>
            {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => {
              const active = m === viewMonth;
              return (
                <Pressable
                  key={m}
                  accessibilityRole="button"
                  onPress={() => {
                    haptics.selection();
                    onChangeView(viewYear, m);
                    setPickerOpen(false);
                  }}
                  style={[
                    styles.monthPill,
                    {
                      backgroundColor: active ? c.primary : c.surface,
                      borderColor: active ? c.primary : c.border,
                    },
                  ]}
                >
                  <AppText
                    style={{
                      fontSize: typography.tiny,
                      fontFamily: active ? fonts.bold : fonts.medium,
                      color: active ? c.primaryForeground : c.text,
                    }}
                  >
                    {getMonthName(m, language, true)}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.yearRow}>
            {years.map((y) => {
              const active = y === viewYear;
              return (
                <Pressable
                  key={y}
                  accessibilityRole="button"
                  onPress={() => {
                    haptics.selection();
                    onChangeView(y, viewMonth);
                    setPickerOpen(false);
                  }}
                  style={[
                    styles.yearPill,
                    {
                      backgroundColor: active ? c.accent : c.surface,
                      borderColor: active ? c.accent : c.border,
                    },
                  ]}
                >
                  <AppText
                    numeric
                    translate={false}
                    style={{
                      fontSize: typography.tiny,
                      fontFamily: active ? fonts.bold : fonts.medium,
                      color: active ? c.onPrimary : c.text,
                    }}
                  >
                    {String(y)}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : (
        <>
          <View style={styles.weekRow}>
            {weekdays.map((wd) => (
              <View key={wd} style={styles.cellSlot}>
                <AppText style={[styles.weekdayText, { color: c.textMuted }]}>{wd}</AppText>
              </View>
            ))}
          </View>

          <View style={styles.grid}>
            {rows.map((week, rIdx) => (
              <View key={rIdx} style={styles.weekRow}>
                {week.map((cell) => {
                  const isDisabled =
                    Boolean(minDate && cell.ymd < minDate) || Boolean(maxDate && cell.ymd > maxDate);
                  const isToday = cell.ymd === today;
                  const isSingleSelected = mode === 'single' && Boolean(selectedDate) && cell.ymd === selectedDate;
                  const isRangeStart = mode === 'range' && Boolean(rangeFrom) && cell.ymd === rangeFrom;
                  const isRangeEnd = mode === 'range' && Boolean(rangeTo) && cell.ymd === rangeTo;
                  const isRangeMiddle =
                    hasCompleteMultiDayRange &&
                    cell.ymd > rangeFrom &&
                    cell.ymd < rangeTo;

                  const isPrimaryCap = isSingleSelected || isRangeStart || isRangeEnd;

                  return (
                    <View key={cell.ymd} style={styles.cellSlot}>
                      {/* Continuous range-band ribbon */}
                      {isRangeMiddle ? (
                        <View
                          pointerEvents="none"
                          style={[styles.bandFull, { backgroundColor: c.selectedSurface }]}
                        />
                      ) : null}
                      {hasCompleteMultiDayRange && isRangeStart ? (
                        <View
                          pointerEvents="none"
                          style={[
                            styles.bandHalfBase,
                            isRtl ? styles.bandLeftHalf : styles.bandRightHalf,
                            { backgroundColor: c.selectedSurface },
                          ]}
                        />
                      ) : null}
                      {hasCompleteMultiDayRange && isRangeEnd ? (
                        <View
                          pointerEvents="none"
                          style={[
                            styles.bandHalfBase,
                            isRtl ? styles.bandRightHalf : styles.bandLeftHalf,
                            { backgroundColor: c.selectedSurface },
                          ]}
                        />
                      ) : null}

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={cell.ymd}
                        accessibilityState={{ disabled: isDisabled, selected: isPrimaryCap }}
                        disabled={isDisabled}
                        onPress={() => {
                          haptics.selection();
                          if (!cell.inCurrentMonth) {
                            const [cy, cm] = cell.ymd.split('-').map(Number);
                            onChangeView(cy, cm);
                          }
                          onSelectDay(cell.ymd);
                        }}
                        style={({ pressed }) => [
                          styles.dayBtn,
                          isPrimaryCap && { backgroundColor: c.primary },
                          !isPrimaryCap && isToday && { borderWidth: 1.5, borderColor: c.primary },
                          !isPrimaryCap && pressed && !isDisabled && { backgroundColor: c.surfaceHover },
                          !cell.inCurrentMonth && !isPrimaryCap && { opacity: 0.36 },
                          isDisabled && { opacity: 0.25 },
                        ]}
                      >
                        <AppText
                          numeric
                          translate={false}
                          style={[
                            styles.dayText,
                            {
                              color: isPrimaryCap
                                ? c.primaryForeground
                                : isRangeMiddle
                                  ? s.isDark
                                    ? c.surfaceNavyFg
                                    : c.primary
                                  : isToday
                                    ? c.accent
                                    : s.text,
                              fontWeight: isPrimaryCap || isToday ? '700' : '500',
                            },
                          ]}
                        >
                          {String(cell.day)}
                        </AppText>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing.sm + 2,
  },
  header: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: 42,
  },
  navBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captionBtn: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.control,
    borderWidth: 1,
  },
  captionText: {
    fontSize: typography.cardTitle,
    fontFamily: fonts.bold,
  },
  monthYearPanel: {
    borderRadius: radius.card,
    borderWidth: 1,
    padding: spacing.sm + 2,
    gap: spacing.sm + 2,
  },
  monthGrid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  monthPill: {
    width: '31.5%',
    minHeight: 36,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yearRow: {
    gap: spacing.xs,
    paddingVertical: spacing.xxs,
  },
  yearPill: {
    paddingHorizontal: spacing.md,
    minHeight: 34,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekRow: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  grid: {
    gap: 4,
  },
  cellSlot: {
    flex: 1,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bandFull: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: 0,
    right: 0,
  },
  bandHalfBase: {
    position: 'absolute',
    top: 3,
    bottom: 3,
  },
  bandLeftHalf: {
    left: 0,
    right: '50%',
  },
  bandRightHalf: {
    left: '50%',
    right: 0,
  },
  weekdayText: {
    fontSize: typography.caption,
    fontFamily: fonts.bold,
  },
  dayBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  dayText: {
    fontSize: typography.body,
  },
});
