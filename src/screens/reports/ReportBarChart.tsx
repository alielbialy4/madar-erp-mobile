import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppSectionHeader, AppText } from '@/components/ui';
import { useColors } from '@/hooks/useColors';
import { money, numberText } from '@/utils/format';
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

export function ReportBarChart({ title, rows, labelKey, valueKey, valueFormat = 'number' }: Props) {
  const c = useColors();
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const { max, bars } = useMemo(() => {
    const parsed = rows
      .map((row, index) => ({
        label: String(row[labelKey] ?? '—'),
        value: Number(row[valueKey] ?? 0),
        index,
      }))
      .filter((r) => Number.isFinite(r.value));
    const peak = Math.max(...parsed.map((r) => Math.abs(r.value)), 1);
    const active = parsed.filter((row) => Math.abs(row.value) > 0);
    const selected = active.length
      ? [...active].sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 12).sort((a, b) => a.index - b.index)
      : parsed.slice(0, 12);
    return { max: peak, bars: selected };
  }, [rows, labelKey, valueKey]);

  const formatValue = (v: number) => (valueFormat === 'money' ? money(v) : numberText(v));
  const styles = useMemo(() => StyleSheet.create({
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
      gap: spacing.xs,
      paddingVertical: spacing.xxs + 2,
      paddingHorizontal: spacing.xs + 2,
      borderRadius: radius.control,
    },
    labels: { ...flexRow, alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md },
    label: { ...textStart, flex: 1, color: c.text, fontFamily: fonts.bold, fontSize: typography.small },
    value: { ...textLtr, color: c.text, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.small },
    track: { height: 7, borderRadius: radius.pill, backgroundColor: c.surfaceMuted, overflow: 'hidden' },
    bar: { height: '100%', borderRadius: radius.pill },
    note: { ...textStart, color: c.textCaption, fontFamily: fonts.regular, fontSize: typography.micro },
  }), [c]);

  if (!bars.length) return null;

  return (
    <View style={styles.surface} accessibilityLabel={`${title}، ${bars.length} قيم`}>
      <AppSectionHeader title={title} />
      <View style={styles.rows}>
        {bars.map((bar, index) => {
          const widthPct = Math.max(bar.value !== 0 ? 3 : 0, Math.round((Math.abs(bar.value) / max) * 100));
          const isSelected = selectedIdx === index;
          return (
            <Pressable
              key={`${bar.label}-${index}`}
              onPress={() => setSelectedIdx((prev) => (prev === index ? null : index))}
              style={[styles.row, isSelected && { backgroundColor: c.selectedSurface }]}
            >
              <View style={styles.labels}>
                <AppText style={[styles.label, isSelected && { color: c.accent }]} numberOfLines={1}>
                  {bar.label}
                </AppText>
                <AppText numeric style={styles.value}>{formatValue(bar.value)}</AppText>
              </View>
              <View style={styles.track}>
                <View style={[styles.bar, { width: `${widthPct}%`, backgroundColor: bar.value < 0 ? c.danger : c.chartPrimary }]} />
              </View>
            </Pressable>
          );
        })}
      </View>
      {rows.length > bars.length ? <AppText style={styles.note}>يعرض حتى 12 نقطة ذات أعلى نشاط بترتيبها الأصلي؛ القائمة أدناه هي المرجع الكامل.</AppText> : null}
    </View>
  );
}
