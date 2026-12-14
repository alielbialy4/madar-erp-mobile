import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppBadge, AppSectionHeader, AppText } from '@/components/ui';
import { FinancialValue } from '@/components/madar';
import { useColors } from '@/hooks/useColors';
import { calendarDateText, numberText } from '@/utils/format';
import { radius, spacing } from '@/constants/spacing';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';

type Props = {
  title: string;
  rows: Record<string, unknown>[];
  labelKey: string;
  valueKey: string;
  valueFormat?: 'money' | 'number';
};

const ISO_YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

function formatChartLabel(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '—';
  if (ISO_YMD_RE.test(trimmed)) {
    return calendarDateText(trimmed);
  }
  if (trimmed.includes('#') && !trimmed.includes('\u2066')) {
    return trimmed.replace(/(#[A-Za-z0-9_-]+)/g, '\u2066$1\u2069');
  }
  return trimmed;
}

export function ReportBarChart({ title, rows, labelKey, valueKey, valueFormat = 'number' }: Props) {
  const c = useColors();
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const { max, bars } = useMemo(() => {
    const parsed = rows
      .map((row, index) => ({
        rawLabel: String(row[labelKey] ?? '—'),
        label: formatChartLabel(String(row[labelKey] ?? '—')),
        value: Number(row[valueKey] ?? 0),
        index,
      }))
      .filter((r) => Number.isFinite(r.value));
    const peak = Math.max(...parsed.map((r) => Math.abs(r.value)), 1);
    const active = parsed.filter((row) => Math.abs(row.value) > 0);
    const selected = active.length
      ? [...active]
          .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
          .slice(0, 12)
          .sort((a, b) => a.index - b.index)
      : parsed.slice(0, 12);
    return { max: peak, bars: selected };
  }, [rows, labelKey, valueKey]);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        surface: {
          gap: spacing.md,
          padding: spacing.lg,
          borderRadius: radius.card,
          borderWidth: 1,
          borderColor: c.borderSubtle,
          backgroundColor: c.surface,
        },
        rows: { gap: spacing.sm + 2 },
        row: {
          gap: spacing.xs + 1,
          paddingVertical: spacing.xs,
          paddingHorizontal: spacing.sm,
          borderRadius: radius.control,
        },
        labels: {
          ...flexRow,
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.md,
        },
        label: {
          ...textStart,
          flex: 1,
          color: c.text,
          fontFamily: fonts.bold,
          fontSize: typography.small,
        },
        value: {
          ...textLtr,
          color: c.text,
          fontFamily: fonts.bold,
          fontWeight: '700',
          fontSize: typography.small,
        },
        track: {
          height: 8,
          borderRadius: radius.pill,
          backgroundColor: c.surfaceMuted,
          overflow: 'hidden',
        },
        bar: { height: '100%', borderRadius: radius.pill },
        note: {
          ...textStart,
          color: c.textCaption,
          fontFamily: fonts.regular,
          fontSize: typography.micro,
        },
      }),
    [c],
  );

  if (!bars.length) return null;

  return (
    <View style={styles.surface} accessibilityLabel={`${title}، ${bars.length} قيم`}>
      <AppSectionHeader
        title={title}
        action={<AppBadge label={numberText(bars.length)} tone="neutral" />}
      />
      <View style={styles.rows}>
        {bars.map((bar, index) => {
          const widthPct = Math.max(bar.value !== 0 ? 3 : 0, Math.round((Math.abs(bar.value) / max) * 100));
          const isSelected = selectedIdx === index;
          return (
            <Pressable
              key={`${bar.rawLabel}-${index}`}
              onPress={() => setSelectedIdx((prev) => (prev === index ? null : index))}
              style={[styles.row, isSelected && { backgroundColor: c.selectedSurface }]}
            >
              <View style={styles.labels}>
                <AppText style={[styles.label, isSelected && { color: c.accent }]} numberOfLines={1}>
                  {bar.label}
                </AppText>
                {valueFormat === 'money' ? (
                  <FinancialValue
                    amount={bar.value}
                    currency="ج.م"
                    level="inline"
                    tone={bar.value < 0 ? 'negative' : 'default'}
                  />
                ) : (
                  <AppText numeric translate={false} style={styles.value}>
                    {`\u2066${numberText(bar.value)}\u2069`}
                  </AppText>
                )}
              </View>
              <View style={styles.track}>
                <View
                  style={[
                    styles.bar,
                    {
                      width: `${widthPct}%`,
                      backgroundColor: bar.value < 0 ? c.danger : c.chartPrimary,
                    },
                  ]}
                />
              </View>
            </Pressable>
          );
        })}
      </View>
      {rows.length > bars.length ? (
        <AppText style={styles.note}>
          يعرض حتى 12 نقطة ذات أعلى نشاط بترتيبها الأصلي؛ القائمة أدناه هي المرجع الكامل.
        </AppText>
      ) : null}
    </View>
  );
}
