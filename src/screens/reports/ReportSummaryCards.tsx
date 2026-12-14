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
  if (format === 'number') return `\u2066${numberText(value)}\u2069`;
  if (format === 'percent') {
    const number = Number(value);
    if (!Number.isFinite(number)) return '\u20660%\u2069';
    const sign = number < 0 ? '-' : '';
    return `\u2066${sign}${numberText(Math.abs(number))}%\u2069`;
  }
  if (format === 'ratio_percent') {
    const number = Number(value);
    if (!Number.isFinite(number)) return '\u20660%\u2069';
    const scaled = number * 100;
    const sign = scaled < 0 ? '-' : '';
    return `\u2066${sign}${numberText(Math.abs(scaled))}%\u2069`;
  }
  return asText(value, '0');
}

function toneFor(
  tone?: string,
  rawValue?: unknown,
  format?: string,
): 'neutral' | 'positive' | 'negative' | 'warning' | 'info' {
  if (format === 'money' || format === 'percent' || format === 'ratio_percent') {
    const num = typeof rawValue === 'number' ? rawValue : typeof rawValue === 'string' ? Number(rawValue) : NaN;
    if (Number.isFinite(num) && num < 0) return 'negative';
  }
  if (tone === 'danger') return 'negative';
  if (tone === 'warning') return 'warning';
  if (tone === 'success') return 'positive';
  if (tone === 'info' || tone === 'primary') return 'info';
  return 'neutral';
}

function extractComparisonDelta(
  comparison: Record<string, unknown> | undefined,
  key: string,
): { label: string; up: boolean } | undefined {
  if (!comparison || typeof comparison !== 'object') return undefined;
  const deltaPercentages = comparison.deltas_pct as Record<string, unknown> | undefined;
  const metricsMap =
    (comparison.metrics as Record<string, unknown> | undefined) ??
    (comparison.deltas as Record<string, unknown> | undefined) ??
    comparison;
  const item = metricsMap?.[key];
  const obj = item && typeof item === 'object' ? (item as Record<string, unknown>) : undefined;
  const pct =
    deltaPercentages?.[key] ??
    obj?.pct_change ??
    obj?.delta_pct ??
    obj?.percent_change ??
    obj?.change_pct;
  if (pct === null || pct === undefined || !Number.isFinite(Number(pct))) return undefined;
  const n = Math.round(Number(pct) * 10) / 10;
  const sign = n > 0 ? '+' : n < 0 ? '-' : '';
  return {
    label: `\u2066${sign}${numberText(Math.abs(n))}%\u2069`,
    up: n >= 0,
  };
}

export function resolveReportKpiBasis(count: number, width: number): `${number}%` {
  if (count <= 1) return '100%';
  if (width < 640) return '47%';
  if (width < 920) {
    if (count === 2 || count === 4) return '48%';
    return '31.5%';
  }
  if (count === 2) return '48%';
  // Avoid single-card wide orphans (4+1, 8+1, 12+1) and uneven 4+2 grids
  if (count === 3 || count === 5 || count === 6 || count === 9 || count % 4 === 1) {
    return '31.5%';
  }
  return '23.5%';
}

export function ReportSummaryCards({ definition, metrics, comparison }: Props) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const isTablet = width >= 640;
  if (!definition.metrics.length) return null;

  const unavailableLabel = t('reports.metrics.unavailable', { defaultValue: 'غير متاح' });
  const count = definition.metrics.length;
  const cellBasis = resolveReportKpiBasis(count, width);

  return (
    <View style={styles.grid}>
      {definition.metrics.map((metric, idx) => {
        const rawVal = metricValue(metrics, metric.key);
        const deltaInfo = extractComparisonDelta(comparison, metric.key);
        const isMoney = metric.format === 'money' && rawVal !== null && Number.isFinite(Number(rawVal));
        return (
          <MetricBlock
            key={metric.key}
            label={metric.label}
            value={isMoney ? Number(rawVal) : formatMetric(rawVal, metric.format, unavailableLabel)}
            currency={isMoney ? 'ج.م' : undefined}
            delta={deltaInfo?.label}
            deltaUp={deltaInfo?.up}
            level={idx === 0 && count === 1 ? 'A' : 'C'}
            tone={toneFor(metric.tone, rawVal, metric.format)}
            style={{
              flexBasis: cellBasis,
              flexGrow: 1,
              minWidth: isTablet ? 168 : 138,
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
