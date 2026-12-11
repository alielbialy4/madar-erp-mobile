import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { MetricBlock } from '@/components/madar';
import type { ReportDefinition } from '@/reports/types';
import { money, numberText, asText } from '@/utils/format';
import { metricValue } from '@/utils/reportNormalizers';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';

type Props = {
  definition: ReportDefinition;
  metrics: Record<string, unknown>;
  comparison?: Record<string, unknown>;
};

function formatMetric(value: unknown, format: string | undefined, unavailableLabel: string): string {
  if (value === null) return unavailableLabel;
  if (format === 'money') return money(value);
  if (format === 'number') return numberText(value);
  if (format === 'percent') {
    const number = Number(value);
    if (!Number.isFinite(number)) return '0%';
    return `${numberText(number)}%`;
  }
  if (format === 'ratio_percent') {
    const number = Number(value);
    if (!Number.isFinite(number)) return '0%';
    return `${numberText(number * 100)}%`;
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

function extractComparisonHint(comparison: Record<string, unknown> | undefined, key: string): string | undefined {
  if (!comparison || typeof comparison !== 'object') return undefined;
  const metricsMap =
    (comparison.metrics as Record<string, unknown> | undefined) ??
    (comparison.deltas as Record<string, unknown> | undefined) ??
    comparison;
  const item = metricsMap?.[key];
  if (!item || typeof item !== 'object') return undefined;
  const obj = item as Record<string, unknown>;
  const pct = obj.pct_change ?? obj.delta_pct ?? obj.percent_change ?? obj.change_pct;
  if (pct === null || pct === undefined || !Number.isFinite(Number(pct))) return undefined;
  const n = Math.round(Number(pct) * 10) / 10;
  const sign = n > 0 ? '+' : '';
  return `${sign}${numberText(n)}%`;
}

export function ReportSummaryCards({ definition, metrics, comparison }: Props) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const isTablet = width >= 840;
  if (!definition.metrics.length) return null;

  const unavailableLabel = t('reports.metrics.unavailable', { defaultValue: 'غير متاح' });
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
        const hint = extractComparisonHint(comparison, metric.key);
        const isMoney = metric.format === 'money' && rawVal !== null && Number.isFinite(Number(rawVal));
        return (
          <MetricBlock
            key={metric.key}
            label={metric.label}
            value={isMoney ? Number(rawVal) : formatMetric(rawVal, metric.format, unavailableLabel)}
            currency={isMoney ? 'ج.م' : undefined}
            hint={hint}
            level={idx === 0 && count === 1 ? 'A' : 'C'}
            tone={toneFor(metric.tone, rawVal, metric.format)}
            style={{
              flexBasis: cellBasis as `${number}%`,
              flexGrow: 1,
              minWidth: isTablet ? 164 : 136,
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
