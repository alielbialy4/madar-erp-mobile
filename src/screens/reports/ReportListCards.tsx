import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppBadge, AppSectionHeader, AppText } from '@/components/ui';
import { chevronForwardIcon } from '@/utils/rtl';
import type { ReportRowField, ReportRowSection } from '@/reports/types';
import { formatRowField, pickRowTitle, REPORT_FALLBACK } from '@/utils/reportNormalizers';
import { money, numberText, dateText, asText } from '@/utils/format';
import { textStart, textLtr, flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';
import type { AppColors } from '@/constants/colors';

const formatters = {
  money,
  number: numberText,
  date: dateText,
  text: asText,
};

type Props = {
  section: ReportRowSection;
  rows: Record<string, unknown>[];
  onNavigate?: (screen: string, params?: Record<string, unknown>) => void;
};

function ReportDataRow({
  row,
  fields,
  titleKey,
  metaKey,
  tablet,
  onPress,
}: {
  row: Record<string, unknown>;
  fields: ReportRowField[];
  titleKey?: string;
  metaKey?: string;
  tablet: boolean;
  onPress?: () => void;
}) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c, tablet), [c, tablet]);
  const primary = fields.find((f) => f.primary) ?? fields[0];
  const title = titleKey
    ? pickRowTitle(row, [titleKey], REPORT_FALLBACK.unspecified)
    : primary
      ? formatRowField(row, primary, formatters)
      : REPORT_FALLBACK.unspecified;
  const meta = metaKey ? formatRowField(row, { key: metaKey, format: 'money' }, formatters) : undefined;
  const secondary = fields.filter((f) => f !== primary);

  const content = (
    <View style={styles.row} accessibilityLabel={`${title}${meta ? `، ${meta}` : ''}`}>
      <View style={styles.identity}>
        <AppText style={styles.title} numberOfLines={2}>{title}</AppText>
        <View style={{ ...flexRow, alignItems: 'center', gap: spacing.xs }}>
          {meta ? (
            <AppText
              numeric
              style={[
                styles.meta,
                (meta.startsWith('-') || meta.startsWith('−')) && { color: c.danger },
              ]}
              numberOfLines={1}
            >
              {meta}
            </AppText>
          ) : null}
          {onPress ? <AppIcon name={chevronForwardIcon()} size={16} color={c.textMuted} /> : null}
        </View>
      </View>
      <View style={styles.fieldGrid}>
        {secondary.map((field) => {
          const value = formatRowField(row, field, formatters);
          if (field.format === 'badge') {
            return (
              <View key={field.key} style={styles.field}>
                <AppText style={styles.label}>{field.label}</AppText>
                <AppBadge label={value} tone="info" dot />
              </View>
            );
          }
          const isNumeric = field.format === 'money' || field.format === 'number';
          const isNegative = isNumeric && (value.startsWith('-') || value.startsWith('−'));
          return (
            <View key={field.key} style={styles.field}>
              <AppText style={styles.label} numberOfLines={1}>{field.label}</AppText>
              <AppText
                numeric={isNumeric}
                style={[
                  styles.value,
                  isNumeric ? textLtr : textStart,
                  isNegative && { color: c.danger },
                ]}
                numberOfLines={2}
              >
                {value}
              </AppText>
            </View>
          );
        })}
      </View>
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} accessibilityRole="button">
      {content}
    </Pressable>
  );
}

export function ReportListCards({ section, rows, onNavigate }: Props) {
  const { width } = useWindowDimensions();
  const isTablet = width >= 600;
  const c = useColors();
  const styles = useMemo(() => createStyles(c, isTablet), [c, isTablet]);

  if (!rows.length) return null;

  return (
    <View style={styles.section}>
      <AppSectionHeader title={section.title} />
      <View style={styles.table}>
        {rows.map((row, index) => {
          const target = section.drillDown ? section.drillDown(row) : null;
          return (
            <ReportDataRow
              key={`${section.id}-${String(row.id ?? row.product_id ?? 'row')}-${index}`}
              row={row}
              fields={section.fields}
              titleKey={section.titleKey}
              metaKey={section.metaKey}
              tablet={isTablet}
              onPress={target && onNavigate ? () => onNavigate(target.screen, target.params) : undefined}
            />
          );
        })}
      </View>
    </View>
  );
}

function createStyles(c: AppColors, tablet: boolean) {
  return StyleSheet.create({
    section: { gap: spacing.sm },
    table: {
      overflow: 'hidden',
      borderRadius: radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    row: {
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.border,
    },
    identity: { ...flexRow, alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md },
    title: { ...textStart, flex: 1, color: c.text, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.body },
    meta: { ...textLtr, color: c.text, fontFamily: fonts.extraBold, fontWeight: '800', fontSize: typography.body },
    fieldGrid: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
    field: {
      minWidth: tablet ? '30%' : '47%',
      flex: 1,
      gap: 2,
      paddingTop: spacing.xs,
    },
    label: { ...textStart, color: c.textCaption, fontFamily: fonts.medium, fontSize: typography.micro },
    value: { color: c.textMuted, fontFamily: fonts.medium, fontSize: typography.small },
  });
}
