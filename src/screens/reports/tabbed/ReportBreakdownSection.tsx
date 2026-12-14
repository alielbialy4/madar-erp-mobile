import React from 'react';
import { View } from 'react-native';
import { AppBadge, AppText } from '@/components/ui';
import { FinancialValue, MadarSurface } from '@/components/madar';
import { useColors } from '@/hooks/useColors';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { calendarDateText, numberText, asText } from '@/utils/format';
import { ReportSectionHeader } from './ReportKpiRow';

export type BreakdownRow = {
  label: string;
  value: unknown;
  format?: 'money' | 'number' | 'text';
  sub?: string;
};

type Props = {
  title: string;
  description?: string;
  rows: BreakdownRow[];
  labelKey?: string;
  valueKey?: string;
  valueFormat?: 'money' | 'number' | 'text';
  data?: Record<string, unknown>[];
};

const ISO_YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

function formatBreakdownLabel(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '—';
  if (ISO_YMD_RE.test(trimmed)) return calendarDateText(trimmed);
  if (trimmed.includes('#') && !trimmed.includes('\u2066')) {
    return trimmed.replace(/(#[A-Za-z0-9_-]+)/g, '\u2066$1\u2069');
  }
  return trimmed;
}

export function ReportBreakdownSection({
  title,
  description,
  rows,
  labelKey,
  valueKey,
  valueFormat,
  data,
}: Props) {
  const c = useColors();
  const list: BreakdownRow[] = rows.length
    ? rows
    : (data ?? []).map((row) => ({
        label: asText(labelKey ? row[labelKey] : row.name ?? row.label, '—'),
        value: valueKey ? row[valueKey] : row.value ?? row.total ?? row.quantity,
        format: valueFormat,
      }));

  if (!list.length) return null;

  const max = Math.max(...list.map((r) => Math.abs(Number(r.value) || 0)), 1);

  return (
    <MadarSurface style={{ gap: spacing.md }}>
      <ReportSectionHeader
        title={title}
        description={description}
        right={<AppBadge label={numberText(list.length)} tone="neutral" />}
      />
      <View style={{ gap: spacing.sm + 2 }}>
        {list.map((row, index) => {
          const num = Number(row.value) || 0;
          const pct = max > 0 ? Math.max(num !== 0 ? 3 : 0, Math.min(100, Math.round((Math.abs(num) / max) * 100))) : 0;
          const effectiveFormat = row.format ?? valueFormat;
          return (
            <View key={`${row.label}-${index}`} style={{ gap: spacing.xs + 1 }}>
              <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
                <AppText
                  style={{
                    flex: 1,
                    color: c.text,
                    fontFamily: fonts.bold,
                    fontSize: typography.small,
                    ...textStart,
                  }}
                  numberOfLines={1}
                >
                  {formatBreakdownLabel(row.label)}
                </AppText>
                {effectiveFormat === 'money' ? (
                  <FinancialValue
                    amount={num}
                    currency="ج.م"
                    level="inline"
                    tone={num < 0 ? 'negative' : 'default'}
                  />
                ) : effectiveFormat === 'number' ? (
                  <AppText
                    numeric
                    translate={false}
                    style={{
                      color: num < 0 ? c.danger : c.text,
                      fontFamily: fonts.bold,
                      fontSize: typography.small,
                      ...textLtr,
                    }}
                  >
                    {`\u2066${numberText(row.value)}\u2069`}
                  </AppText>
                ) : (
                  <AppText
                    style={{
                      color: c.text,
                      fontFamily: fonts.bold,
                      fontSize: typography.small,
                      ...textStart,
                    }}
                  >
                    {asText(row.value, '—')}
                  </AppText>
                )}
              </View>
              {row.sub ? (
                <AppText style={{ color: c.textMuted, fontSize: typography.caption, ...textStart }}>
                  {row.sub}
                </AppText>
              ) : null}
              <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: c.surfaceMuted, overflow: 'hidden' }}>
                <View
                  style={{
                    width: `${pct}%`,
                    height: '100%',
                    backgroundColor: num < 0 ? c.danger : c.chartPrimary,
                    borderRadius: radius.pill,
                  }}
                />
              </View>
            </View>
          );
        })}
      </View>
    </MadarSurface>
  );
}
