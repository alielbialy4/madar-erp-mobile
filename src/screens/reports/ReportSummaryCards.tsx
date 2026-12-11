import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { MetricBlock } from '@/components/madar';
import type { ReportDefinition } from '@/reports/types';
import { money, numberText, asText } from '@/utils/format';
import { metricValue } from '@/utils/reportNormalizers';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';

type Props = { definition: ReportDefinition; metrics: Record<string, unknown> };

function formatMetric(value: unknown, format?: string): string {
  if (value === null) return 'غير متاح';
  if (format === 'money') return money(value);
  if (format === 'number') return numberText(value);
  if (format === 'percent') {
    const number = Number(value);
    if (!Number.isFinite(number)) return '0%';
    return `${numberText(number <= 1 && number > 0 ? number * 100 : number)}%`;
  }
  return asText(value, '0');
}

function toneFor(tone?: string, rawValue?: unknown, format?: string): 'neutral' | 'positive' | 'negative' | 'warning' | 'info' {
  if ((format === 'money' || format === 'percent') && (tone === 'success' || tone === 'primary')) {
    const num = typeof rawValue === 'number' ? rawValue : typeof rawValue === 'string' ? Number(rawValue) : NaN;
    if (Number.isFinite(num) && num < 0) return 'negative';
  }
  if (tone === 'danger') return 'negative';
  if (tone === 'warning') return 'warning';
  if (tone === 'success') return 'positive';
  if (tone === 'info') return 'info';
  return 'neutral';
}

export function ReportSummaryCards({ definition, metrics }: Props) {
  const { width } = useWindowDimensions();
  const isTablet = width >= 840;
  if (!definition.metrics.length) return null;

  const count = definition.metrics.length;
  const cellBasis = isTablet
    ? count >= 4
      ? '23.5%'
      : count === 3
        ? '31.5%'
        : '48.5%'
    : '47.5%';

  return (
    <View style={styles.grid}>
      {definition.metrics.map((metric, idx) => {
        const rawVal = metricValue(metrics, metric.key);
        return (
          <MetricBlock
            key={metric.key}
            label={metric.label}
            value={formatMetric(rawVal, metric.format)}
            level={idx === 0 && count === 1 ? 'A' : 'C'}
            tone={toneFor(metric.tone, rawVal, metric.format)}
            style={{
              flexBasis: cellBasis as `${number}%`,
              flexGrow: 1,
              minWidth: isTablet ? 164 : 140,
            }}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.md,
  },
});
