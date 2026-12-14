import React, { useMemo, useState } from 'react';
import { LayoutChangeEvent, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { Text } from '@/components/ui/AppText';
import { FinancialValue } from '@/components/madar/FinancialValue';
import { elevation } from '@/constants/elevation';
import { fonts } from '@/constants/fonts';
import { contentAreaRtl, flexRow, textLtr, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useColors } from '@/hooks/useColors';
import { SurfaceProvider } from '@/providers/SurfaceContext';
import { useLocaleStore } from '@/store/localeStore';
import { numberText } from '@/utils/format';
import { DashboardSection } from './DashboardSection';

export type HourlySalesPoint = {
  hour: number;
  label: string;
  value: number;
  orders?: number | null;
};

type Props = {
  title: string;
  hint?: string;
  data: HourlySalesPoint[];
  currency?: string;
};

const Y_STEPS = 4;
const CHART_HEIGHT = 172;
const Y_AXIS_WIDTH = 48;

function formatCompactTick(value: number): string {
  if (value === 0) return '0';
  const absolute = Math.abs(value);
  const formatted =
    absolute >= 1_000_000
      ? `${(absolute / 1_000_000).toFixed(1)}M`
      : absolute >= 10_000
        ? `${Math.round(absolute / 1_000)}k`
        : absolute >= 1_000
          ? `${(absolute / 1_000).toFixed(1)}k`
          : numberText(Math.round(absolute));
  return value < 0 ? `−${formatted}` : formatted;
}

export function DashboardHourlySalesChart({
  title,
  hint,
  data,
  currency = 'ج.م',
}: Props) {
  const c = useColors();
  const language = useLocaleStore((s) => s.language);
  const langPrefix = (language ?? 'ar').slice(0, 2);
  const L = (ar: string, en: string, fr: string) =>
    langPrefix === 'fr' ? fr : langPrefix === 'en' ? en : ar;

  const [containerWidth, setContainerWidth] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const stats = useMemo(() => {
    let peakVal = 0;
    let peakIdx = -1;
    let minVal = 0;
    let total = 0;
    let activeCount = 0;

    data.forEach((pt, idx) => {
      const v = Number(pt.value) || 0;
      total += v;
      if (v !== 0) activeCount += 1;
      if (v < minVal) minVal = v;
      if (v > peakVal) {
        peakVal = v;
        peakIdx = idx;
      }
    });

    return {
      peakVal,
      minVal,
      peakIdx,
      peakPoint: peakIdx >= 0 ? data[peakIdx] : null,
      total,
      activeCount,
    };
  }, [data]);

  if (!data.length) return null;

  const maxScale = stats.peakVal > 0 ? stats.peakVal * 1.14 : 0;
  const minScale = stats.minVal < 0 ? stats.minVal * 1.14 : 0;
  const scaleRange = maxScale - minScale || 1;
  const zeroY = (maxScale / scaleRange) * CHART_HEIGHT;
  const yTicks = Array.from(
    { length: Y_STEPS + 1 },
    (_, i) => maxScale - (scaleRange / Y_STEPS) * i,
  );

  const availablePlotWidth = Math.max(containerWidth - Y_AXIS_WIDTH - spacing.sm, 0);
  const minSlotWidth = 12.5;
  const slotWidth =
    availablePlotWidth > 0
      ? Math.max(minSlotWidth, availablePlotWidth / data.length)
      : 22;
  const barWidth = Math.max(6, Math.min(20, Math.floor(slotWidth * 0.62)));
  const plotWidth = Math.max(data.length * slotWidth, availablePlotWidth);
  const scrollable = availablePlotWidth > 0 && plotWidth > availablePlotWidth + 2;
  const labelStride = slotWidth >= 34 ? 2 : slotWidth >= 20 ? 3 : 4;

  const activePoint =
    selectedIdx != null && data[selectedIdx] ? data[selectedIdx] : stats.peakPoint;

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0) setContainerWidth(w);
  };

  const plotView = (
    <View style={{ width: plotWidth }}>
      <View style={[styles.plotArea, { height: CHART_HEIGHT, borderBottomColor: c.borderSubtle }]}>
        {yTicks.slice(1, -1).map((tick, idx) => {
          const top = ((maxScale - tick) / scaleRange) * CHART_HEIGHT;
          return (
            <View
              key={`grid-${idx}`}
              style={[styles.gridLine, { top, backgroundColor: c.borderSubtle }]}
            />
          );
        })}
        <View
          style={[
            styles.zeroLine,
            { top: zeroY, backgroundColor: c.border },
          ]}
        />

        <View style={[styles.barsRow, { height: CHART_HEIGHT }]}>
          {data.map((pt, idx) => {
            const val = Number(pt.value) || 0;
            const isZero = val === 0;
            const isPeak = idx === stats.peakIdx && val > 0;
            const isSelected = selectedIdx === idx;
            const barHeight = isZero
              ? 3
              : Math.max(6, Math.round((Math.abs(val) / scaleRange) * CHART_HEIGHT));
            const barTop = val > 0 ? zeroY - barHeight : val < 0 ? zeroY : zeroY - 1.5;

            return (
              <Pressable
                key={`hr-${pt.hour}-${idx}`}
                onPress={() => setSelectedIdx((prev) => (prev === idx ? null : idx))}
                accessibilityRole="button"
                accessibilityLabel={`${pt.label}: ${numberText(val)} ${currency}`}
                style={({ pressed }) => [
                  styles.barSlot,
                  { width: slotWidth },
                  (isSelected || pressed) && { backgroundColor: c.softPrimary },
                ]}
              >
                {isPeak && !isSelected ? (
                  <View
                    style={[
                      styles.peakDot,
                      { top: Math.max(0, barTop - 6), backgroundColor: c.chartPrimary },
                    ]}
                  />
                ) : null}
                <View
                  style={[
                    styles.bar,
                    val < 0 && styles.negativeBar,
                    {
                      width: barWidth,
                      height: barHeight,
                      top: barTop,
                      backgroundColor: isZero
                        ? c.border
                        : val < 0
                          ? c.danger
                        : isSelected || isPeak
                          ? c.chartPrimary
                          : c.accent,
                      opacity: isZero ? 0.55 : val < 0 || isSelected || isPeak ? 1 : 0.72,
                    },
                  ]}
                />
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.xAxisRow}>
        {data.map((pt, idx) => {
          const isSelected = selectedIdx === idx;
          const isPeak = idx === stats.peakIdx && stats.peakVal > 0;
          const showTick =
            idx % labelStride === 0 ||
            isSelected ||
            (isPeak && slotWidth >= 26 && idx % labelStride !== 1 && idx % labelStride !== labelStride - 1);
          return (
            <View key={`lbl-${pt.hour}-${idx}`} style={[styles.xTickSlot, { width: slotWidth }]}>
              {showTick ? (
                <View style={styles.xTickFloating}>
                  <Text
                    translate={false}
                    numberOfLines={1}
                    style={[
                      styles.xTickLabel,
                      {
                        color: isSelected || isPeak ? c.accent : c.textMuted,
                        fontFamily: isSelected || isPeak ? fonts.bold : fonts.medium,
                      },
                    ]}
                  >
                    {pt.label}
                  </Text>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );

  const badgeText =
    stats.activeCount > 0
      ? `${numberText(stats.activeCount)} ${L('ساعة نشطة', 'active hrs', 'h actives')}`
      : L('لا يوجد نشاط', 'No activity', 'Aucune activité');

  return (
    <DashboardSection
      title={title}
      hint={hint}
      icon="schedule"
      iconTone="accent"
      badge={badgeText}
      badgeTone={stats.activeCount > 0 ? 'info' : 'neutral'}
    >
      <SurfaceProvider tier="light">
        <View
          style={[
            styles.card,
            { backgroundColor: c.surface, borderColor: c.borderSubtle },
            elevation(c, 'sm'),
          ]}
        >
          {/* Summary KPI Strip */}
          <View
            style={[
              styles.summaryStrip,
              { backgroundColor: c.surfaceMuted, borderBottomColor: c.borderSubtle },
            ]}
          >
            <View style={styles.summaryTile}>
              <View style={styles.summaryLabelRow}>
                <AppIcon name="trending-up" size={14} color={c.accent} />
                <Text style={[styles.summaryLabel, { color: c.textMuted }]}>
                  {selectedIdx != null
                    ? L('الساعة المحددة', 'Selected hour', 'Heure sélectionnée')
                    : L('ساعة الذروة', 'Peak hour', 'Heure de pointe')}
                </Text>
              </View>
              {activePoint && (selectedIdx != null || stats.peakVal > 0) ? (
                <View style={styles.peakValueRow}>
                  <View
                    style={[
                      styles.hourPill,
                      { backgroundColor: c.softPrimary, borderColor: c.softPrimaryBorder },
                    ]}
                  >
                    <Text translate={false} style={[styles.hourPillText, { color: c.accent }]}>
                      {activePoint.label}
                    </Text>
                  </View>
                  <FinancialValue
                    amount={activePoint.value}
                    currency={currency}
                    level="inline"
                    tone={activePoint.value < 0 ? 'negative' : 'default'}
                    align="start"
                  />
                  {activePoint.orders != null && Number(activePoint.orders) > 0 ? (
                    <Text style={[styles.ordersHint, { color: c.textMuted }]}>
                      {`· ${numberText(Number(activePoint.orders))} ${L('طلب', 'orders', 'cmd')}`}
                    </Text>
                  ) : null}
                </View>
              ) : (
                <Text style={[styles.emptyMetric, { color: c.textMuted }]}>—</Text>
              )}
            </View>

            <View style={[styles.summaryDivider, { backgroundColor: c.borderSubtle }]} />

            <View style={styles.summaryTileEnd}>
              <Text style={[styles.summaryLabel, { color: c.textMuted }]}>
                {L('إجمالي الفترة', 'Period total', 'Total période')}
              </Text>
              <FinancialValue
                amount={stats.total}
                currency={currency}
                level="inline"
                align="end"
              />
            </View>
          </View>

          {/* 24-Hour Vertical Column Plot */}
          <View style={styles.chartBody} onLayout={onLayout}>
            <View style={[styles.chartRow, contentAreaRtl]}>
              <View style={[styles.yAxis, { width: Y_AXIS_WIDTH, height: CHART_HEIGHT }]}>
                {yTicks.map((tick, idx) => (
                  <Text
                    key={`ytick-${idx}`}
                    numeric
                    translate={false}
                    style={[styles.yTickLabel, { color: c.textCaption }]}
                  >
                    {formatCompactTick(tick)}
                  </Text>
                ))}
              </View>

              {scrollable ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.scrollContent}
                >
                  {plotView}
                </ScrollView>
              ) : (
                plotView
              )}
            </View>
          </View>
        </View>
      </SurfaceProvider>
    </DashboardSection>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.xxl,
    borderWidth: 1,
    overflow: 'hidden',
    width: '100%',
  },
  summaryStrip: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 4,
    borderBottomWidth: 1,
  },
  summaryTile: {
    flex: 1,
    minWidth: 180,
    gap: 4,
  },
  summaryTileEnd: {
    alignItems: 'flex-end',
    gap: 4,
  },
  summaryDivider: {
    width: 1,
    alignSelf: 'stretch',
    minHeight: 28,
  },
  summaryLabelRow: {
    ...flexRow,
    alignItems: 'center',
    gap: 5,
  },
  summaryLabel: {
    ...textStart,
    fontSize: typography.tiny,
    fontFamily: fonts.bold,
  },
  peakValueRow: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
  hourPill: {
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  hourPillText: {
    fontSize: 11.5,
    fontFamily: fonts.bold,
  },
  ordersHint: {
    fontSize: typography.tiny,
    fontFamily: fonts.medium,
  },
  emptyMetric: {
    ...textStart,
    fontSize: typography.small,
    fontFamily: fonts.bold,
  },
  chartBody: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm + 2,
  },
  chartRow: {
    ...flexRow,
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  yAxis: {
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  yTickLabel: {
    ...textLtr,
    fontSize: 10.5,
    fontFamily: fonts.bold,
  },
  scrollContent: {
    flexGrow: 1,
  },
  plotArea: {
    position: 'relative',
    borderBottomWidth: 1,
    justifyContent: 'flex-end',
  },
  gridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
  },
  zeroLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
  },
  barsRow: {
    ...flexRow,
    alignItems: 'flex-end',
  },
  barSlot: {
    height: '100%',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'flex-end',
    borderTopLeftRadius: radius.sm,
    borderTopRightRadius: radius.sm,
    gap: 3,
  },
  peakDot: {
    width: 5,
    height: 5,
    borderRadius: radius.pill,
  },
  bar: {
    position: 'absolute',
    alignSelf: 'center',
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
  },
  negativeBar: {
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 5,
    borderBottomRightRadius: 5,
  },
  xAxisRow: {
    ...flexRow,
    alignItems: 'center',
    minHeight: 28,
    paddingTop: 6,
    paddingHorizontal: 6,
  },
  xTickSlot: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  xTickFloating: {
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  xTickLabel: {
    fontSize: 10.5,
    textAlign: 'center',
  },
});
