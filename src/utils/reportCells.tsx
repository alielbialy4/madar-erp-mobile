import React from 'react';
import { AppText } from '@/components/ui';
import { FinancialValue } from '@/components/madar';
import { textLtr } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { numberText } from '@/utils/format';

const tabularNums = { fontVariant: ['tabular-nums'] as ('tabular-nums')[] };

export function numMeta(value: unknown, digits = 4): React.ReactNode {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return <AppText style={[textLtr, tabularNums]}>0</AppText>;
  }
  const cleaned = Math.round(n * 10 ** digits) / 10 ** digits;
  const normalized = Object.is(cleaned, -0) ? 0 : cleaned;
  const formatted = Math.abs(normalized).toLocaleString('en-US', { maximumFractionDigits: digits });
  const signed = normalized < 0 ? `-${formatted}` : formatted;
  return (
    <AppText numeric translate={false} style={[textLtr, tabularNums, { fontFamily: fonts.bold }]}>
      {`\u2066${signed}\u2069`}
    </AppText>
  );
}

export function moneyMeta(value: unknown): React.ReactNode {
  if (value === null || value === undefined || value === '') {
    return <AppText style={textLtr}>—</AppText>;
  }
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) {
    return <AppText style={textLtr}>—</AppText>;
  }
  return (
    <FinancialValue
      amount={num}
      currency="ج.م"
      level="inline"
      align="end"
      tone={num < 0 ? 'negative' : 'default'}
    />
  );
}

export function barcodeMeta(value: unknown): React.ReactNode {
  const text = value == null || value === '' ? '—' : String(value);
  return (
    <AppText translate={false} style={[textLtr, { fontFamily: fonts.medium }]}>
      {text === '—' ? '—' : `\u2066${text}\u2069`}
    </AppText>
  );
}

export function pctMeta(value: unknown, digits = 1): React.ReactNode {
  const n = Number(value);
  if (!Number.isFinite(n)) return <AppText style={textLtr}>—</AppText>;
  const absFormatted = Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: digits });
  const signed = n < 0 ? `-${absFormatted}%` : `${absFormatted}%`;
  return (
    <AppText numeric translate={false} style={[textLtr, tabularNums, { fontFamily: fonts.bold }]}>
      {`\u2066${signed}\u2069`}
    </AppText>
  );
}

export function textMeta(value: unknown, fallback = '—'): React.ReactNode {
  const text = value == null || value === '' ? fallback : String(value);
  return <AppText>{text}</AppText>;
}

export function countMeta(value: unknown): React.ReactNode {
  return (
    <AppText numeric translate={false} style={[textLtr, tabularNums, { fontFamily: fonts.bold }]}>
      {`\u2066${numberText(value)}\u2069`}
    </AppText>
  );
}
