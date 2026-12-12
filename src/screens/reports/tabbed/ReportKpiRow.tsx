import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppSectionHeader, AppText } from '@/components/ui';
import { MetricBlock } from '@/components/madar';
import { useColors } from '@/hooks/useColors';
import { flexRow, textStart } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';
import { money, numberText, asText } from '@/utils/format';
import { resolveReportKpiBasis } from '../ReportSummaryCards';

export type KpiItem = {
  key: string;
  label: string;
  format?: 'money' | 'number' | 'percent' | 'text';
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'info';
};

type Props = {
  items: KpiItem[];
  summary: Record<string, unknown>;
  comparison?: Record<string, unknown> | null;
};

function resolveDelta(
  comparison: Record<string, unknown> | null | undefined,
  key: string,
): { label: string; up: boolean } | undefined {
  if (!comparison || typeof comparison !== 'object') return undefined;
  const deltas =
    (comparison.deltas as Record<string, unknown> | undefined) ??
    (comparison.summary_deltas as Record<string, unknown> | undefined) ??
    comparison;
  const entry = deltas[key];
  let pct: number | null = null;
  if (entry && typeof entry === 'object') {
    const obj = entry as Record<string, unknown>;
    const rawPct = obj.pct ?? obj.delta_pct ?? obj.change_pct ?? obj.percentage;
    if (rawPct !== null && rawPct !== undefined && Number.isFinite(Number(rawPct))) {
      pct = Number(rawPct);
    }
  } else if (typeof entry === 'number' && Number.isFinite(entry)) {
    pct = entry;
  }
  if (pct === null) return undefined;
  const rounded = Math.round(pct * 10) / 10;
  const sign = rounded > 0 ? '+' : rounded < 0 ? '-' : '';
  return {
    label: `\u2066${sign}${Math.abs(rounded)}%\u2069`,
    up: rounded >= 0,
  };
}

function formatNonMoneyValue(value: unknown, format?: KpiItem['format']): string {
  switch (format) {
    case 'money':
      return money(value);
    case 'number':
      return `\u2066${numberText(value)}\u2069`;
    case 'percent': {
      const n = Number(value);
      if (!Number.isFinite(n)) return '\u20660%\u2069';
      const sign = n < 0 ? '-' : '';
      return `\u2066${sign}${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 1 })}%\u2069`;
    }
    default:
      return asText(value, '—');
  }
}

function mapTone(
  tone: KpiItem['tone'],
  rawValue?: unknown,
  format?: KpiItem['format'],
): 'neutral' | 'positive' | 'negative' | 'warning' | 'info' {
  if (format === 'money' || format === 'percent') {
    const num = typeof rawValue === 'number' ? rawValue : typeof rawValue === 'string' ? Number(rawValue) : NaN;
    if (Number.isFinite(num) && num < 0) return 'negative';
  }
  switch (tone) {
    case 'success':
      return 'positive';
    case 'warning':
      return 'warning';
    case 'danger':
      return 'negative';
    case 'info':
    case 'primary':
      return 'info';
    default:
      return 'neutral';
  }
}

export function ReportKpiRow({ items, summary, comparison }: Props) {
  const { width } = useWindowDimensions();
  const isTablet = width >= 640;
  if (!items.length) return null;

  const cellBasis = resolveReportKpiBasis(items.length, width);

  return (
    <View style={styles.grid}>
      {items.map((item) => {
        const raw = summary[item.key];
        const isMoney = item.format === 'money' && raw !== null && raw !== undefined && Number.isFinite(Number(raw));
        const deltaInfo = resolveDelta(comparison, item.key);
        return (
          <MetricBlock
            key={item.key}
            label={item.label}
            value={isMoney ? Number(raw) : formatNonMoneyValue(raw, item.format)}
            currency={isMoney ? 'ج.م' : undefined}
            delta={deltaInfo?.label}
            deltaUp={deltaInfo?.up}
            level="C"
            tone={mapTone(item.tone, raw, item.format)}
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

export function ReportSectionHeader({
  title,
  description,
  right,
}: {
  title: string;
  description?: string;
  right?: React.ReactNode;
}) {
  const c = useColors();
  return (
    <View style={{ gap: 2 }}>
      <AppSectionHeader title={title} action={right} />
      {description ? (
        <AppText
          style={{
            color: c.textMuted,
            fontFamily: fonts.regular,
            fontSize: typography.caption,
            ...textStart,
          }}
        >
          {description}
        </AppText>
      ) : null}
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
