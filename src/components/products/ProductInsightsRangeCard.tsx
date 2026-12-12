import React, { useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppDateRangePicker } from '@/components/ui/AppDateRangePicker';
import { AppBadge, AppChip } from '@/components/ui';
import { MadarSurface } from '@/components/madar';
import { flexRow, textStart } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import {
  RANGE_PRESETS,
  detectActivePreset,
  rangeDaysBadge,
} from './productInsightsUtils';
import { Text } from '@/components/ui/AppText';

type Range = { from: string; to: string };

type Props = {
  range: Range;
  appliedRange?: Range | null;
  onRangeChange: (key: 'from' | 'to', value: string) => void;
  onPresetSelect: (days: number) => void;
};

export function ProductInsightsRangeCard({ range, onRangeChange, onPresetSelect }: Props) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const tablet = width >= 900;
  const activePreset = useMemo(() => detectActivePreset(range.from, range.to), [range.from, range.to]);
  const daysBadge = rangeDaysBadge(range.from, range.to);

  return (
    <MadarSurface style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: c.text }]}>نطاق التحليل الزمني</Text>
          {daysBadge ? <AppBadge label={daysBadge} tone="info" /> : null}
        </View>
        <View style={styles.presetsRow}>
          {RANGE_PRESETS.map((preset) => (
            <AppChip
              key={preset.days}
              label={preset.label}
              active={activePreset === preset.days}
              onPress={() => onPresetSelect(preset.days)}
            />
          ))}
        </View>
      </View>

      <View style={tablet ? { maxWidth: 460 } : undefined}>
        <AppDateRangePicker
          fromDate={range.from}
          toDate={range.to}
          onChangeFrom={(from) => onRangeChange('from', from)}
          onChangeTo={(to) => onRangeChange('to', to)}
          onApplyRange={(from, to) => {
            onRangeChange('from', from);
            onRangeChange('to', to);
          }}
        />
      </View>
    </MadarSurface>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
  },
  headerRow: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  titleRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs,
  },
  title: {
    ...textStart,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  presetsRow: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
});
