import type { TextStyle } from 'react-native';
import { textStart, textLtr } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';

export type TextStylePreset =
  | 'display'
  | 'pageTitle'
  | 'entityTitle'
  | 'sectionTitle'
  | 'cardTitle'
  | 'rowPrimary'
  | 'rowSecondary'
  | 'body'
  | 'bodyMedium'
  | 'caption'
  | 'metadata'
  | 'statusText'
  | 'controlLabel'
  | 'buttonLabel'
  | 'badge'
  | 'navLabel'
  | 'heroMetric'
  | 'largeFinancial'
  | 'financialValue'
  | 'metric'
  | 'metricLarge'
  | 'label'
  | 'helper';

const tabular: TextStyle = {
  fontVariant: ['tabular-nums'],
};

const presets: Record<TextStylePreset, TextStyle> = {
  display: {
    ...textStart,
    fontSize: typography.display,
    lineHeight: 38,
    fontFamily: fonts.extraBold,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  pageTitle: {
    ...textStart,
    fontSize: typography.pageTitle,
    lineHeight: 32,
    fontFamily: fonts.bold,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  entityTitle: {
    ...textStart,
    fontSize: typography.entityTitle,
    lineHeight: 26,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  sectionTitle: {
    ...textStart,
    fontSize: typography.sectionTitle,
    lineHeight: 24,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  cardTitle: {
    ...textStart,
    fontSize: typography.cardTitle,
    lineHeight: 22,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  rowPrimary: {
    ...textStart,
    fontSize: typography.rowPrimary,
    lineHeight: 22,
    fontFamily: fonts.medium,
    fontWeight: '600',
  },
  rowSecondary: {
    ...textStart,
    fontSize: typography.rowSecondary,
    lineHeight: 19,
    fontFamily: fonts.regular,
  },
  body: {
    ...textStart,
    fontSize: typography.body,
    lineHeight: 21,
    fontFamily: fonts.regular,
  },
  bodyMedium: {
    ...textStart,
    fontSize: typography.bodyEmphasis,
    lineHeight: 21,
    fontFamily: fonts.medium,
    fontWeight: '600',
  },
  caption: {
    ...textStart,
    fontSize: typography.caption,
    lineHeight: 18,
    fontFamily: fonts.regular,
  },
  metadata: {
    ...textStart,
    fontSize: typography.metadata,
    lineHeight: 18,
    fontFamily: fonts.regular,
  },
  statusText: {
    ...textStart,
    fontSize: typography.statusText,
    lineHeight: 16,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  controlLabel: {
    ...textStart,
    fontSize: typography.controlLabel,
    lineHeight: 19,
    fontFamily: fonts.medium,
    fontWeight: '600',
  },
  buttonLabel: {
    ...textStart,
    fontSize: typography.buttonLabel,
    lineHeight: 21,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  badge: {
    ...textStart,
    fontSize: typography.badge,
    lineHeight: 16,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  navLabel: {
    ...textStart,
    fontSize: typography.navLabel,
    lineHeight: 15,
    fontFamily: fonts.medium,
    fontWeight: '600',
  },
  heroMetric: {
    ...textLtr,
    ...tabular,
    fontSize: typography.heroMetric,
    lineHeight: 44,
    fontFamily: fonts.numericBold,
    fontWeight: '700',
    letterSpacing: -0.7,
  },
  largeFinancial: {
    ...textLtr,
    ...tabular,
    fontSize: typography.largeFinancial,
    lineHeight: 36,
    fontFamily: fonts.numericBold,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  financialValue: {
    ...textLtr,
    ...tabular,
    fontSize: typography.financialValue,
    lineHeight: 28,
    fontFamily: fonts.numericSemiBold,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  metric: {
    ...textLtr,
    ...tabular,
    fontSize: typography.metric,
    lineHeight: 28,
    fontFamily: fonts.numericSemiBold,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  metricLarge: {
    ...textLtr,
    ...tabular,
    fontSize: typography.metricLarge,
    lineHeight: 36,
    fontFamily: fonts.numericBold,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  label: {
    ...textStart,
    fontSize: typography.fieldLabel,
    lineHeight: 19,
    fontFamily: fonts.medium,
    fontWeight: '600',
  },
  helper: {
    ...textStart,
    fontSize: typography.helper,
    lineHeight: 18,
    fontFamily: fonts.regular,
  },
};

export function textStyle(preset: TextStylePreset): TextStyle {
  return presets[preset];
}

export const textPresets = presets;
