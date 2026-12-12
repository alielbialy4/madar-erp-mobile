import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppBadge, AppSectionHeader, AppText } from '@/components/ui';
import { FinancialValue } from '@/components/madar';
import { chevronForwardIcon } from '@/utils/rtl';
import type { ReportRowField, ReportRowSection } from '@/reports/types';
import { formatRowField, pickRowTitle, REPORT_FALLBACK } from '@/utils/reportNormalizers';
import { money, numberText, dateText, calendarDateText, asText } from '@/utils/format';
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

const ISO_YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

function cleanBidiDisplay(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return trimmed;
  if (ISO_YMD_RE.test(trimmed)) {
    return calendarDateText(trimmed);
  }
  if (trimmed.includes('#') && !trimmed.includes('\u2066')) {
    return trimmed.replace(/(#[A-Za-z0-9_-]+)/g, '\u2066$1\u2069');
  }
  return trimmed;
}

function resolveBadgeTone(
  rawValue: unknown,
  labelText: string,
): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  const code = String(rawValue ?? labelText ?? '')
    .trim()
    .toLowerCase();
  if (
    [
      'completed',
      'complete',
      'success',
      'active',
      'paid',
      'posted',
      'approved',
      'fulfilled',
      'confirmed',
      'delivered',
      'healthy',
      'ok',
      'ready',
      'reconciled',
      'settled',
      'valid',
      'in',
      'cash_in',
      'addition',
      'deposit',
      'مكتمل',
      'نشط',
      'مدفوع',
      'مرحّل',
      'سليم',
      'جاهز',
      'مطابق',
      'وارد',
    ].includes(code)
  ) {
    return 'success';
  }
  if (
    [
      'pending',
      'open',
      'in_transit',
      'preparing',
      'partial',
      'partially_paid',
      'partially_refunded',
      'partially_settled',
      'partially_used',
      'near_expiry',
      'low',
      'medium',
      'warning',
      'deferred',
      'unsettled',
      'قيد الانتظار',
      'مفتوحة',
      'منخفض',
      'تنبيه',
      'قريب الانتهاء',
    ].includes(code)
  ) {
    return 'warning';
  }
  if (
    [
      'cancelled',
      'failed',
      'rejected',
      'overdue',
      'expired',
      'expired_batch',
      'critical',
      'blocked',
      'unpaid',
      'out',
      'cash_out',
      'subtraction',
      'refund',
      'loss',
      'damage',
      'cache_mismatch',
      'ملغي',
      'فشل',
      'متأخر',
      'منتهي',
      'حرج',
      'محظور',
      'صادر',
    ].includes(code)
  ) {
    return 'danger';
  }
  if (code === '—' || code === 'draft' || code === 'closed' || code === 'inactive' || code === 'مغلقة') {
    return 'neutral';
  }
  return 'info';
}

function resolveFieldRender(row: Record<string, unknown>, field: ReportRowField): {
  text: string;
  moneyAmount: number | null;
} {
  let capturedMoney: number | null = null;
  const text = formatRowField(row, field, {
    ...formatters,
    money: (raw) => {
      const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
      capturedMoney = Number.isFinite(n) ? n : 0;
      return money(raw);
    },
  });
  return { text, moneyAmount: field.format === 'money' ? capturedMoney : null };
}

function ReportDataRow({
  row,
  fields,
  titleKey,
  metaKey,
  tablet,
  isLast,
  onPress,
}: {
  row: Record<string, unknown>;
  fields: ReportRowField[];
  titleKey?: string;
  metaKey?: string;
  tablet: boolean;
  isLast: boolean;
  onPress?: () => void;
}) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c, tablet), [c, tablet]);
  const primary = fields.find((f) => f.primary) ?? fields[0];
  const rawTitle = titleKey
    ? pickRowTitle(row, [titleKey], REPORT_FALLBACK.unspecified)
    : primary
      ? formatRowField(row, primary, formatters)
      : REPORT_FALLBACK.unspecified;
  const title = cleanBidiDisplay(rawTitle);

  const metaResolved = metaKey ? resolveFieldRender(row, { key: metaKey, label: '', format: 'money' }) : null;
  const secondary = fields.filter((f) => f !== primary);

  // Compact statement-style horizontal row when there is no separate metaKey and only 1-2 secondary columns
  // (e.g. Operational P&L statement rows, Payment Mix rows, Aging buckets, 2-col summaries).
  const isCompactStatement = !metaKey && secondary.length > 0 && secondary.length <= 2;
  const statementMoneyField = isCompactStatement
    ? secondary.find((f) => f.format === 'money') ?? secondary[secondary.length - 1]
    : null;
  const statementSubField =
    isCompactStatement && secondary.length === 2
      ? secondary.find((f) => f !== statementMoneyField) ?? null
      : null;

  if (isCompactStatement && statementMoneyField) {
    const mainResolved = resolveFieldRender(row, statementMoneyField);
    const subResolved = statementSubField ? resolveFieldRender(row, statementSubField) : null;
    const isMainNumeric =
      statementMoneyField.format === 'number' ||
      statementMoneyField.format === 'percent' ||
      statementMoneyField.format === 'ratio_percent';

    const compactContent = (
      <View
        style={[styles.statementRow, isLast && { borderBottomWidth: 0 }]}
        accessibilityLabel={`${title}، ${mainResolved.text}`}
      >
        <View style={styles.statementIdentity}>
          <AppText style={styles.title} numberOfLines={2}>
            {title}
          </AppText>
          {statementSubField && subResolved ? (
            statementSubField.format === 'badge' ? (
              <AppBadge
                label={subResolved.text}
                tone={resolveBadgeTone(row[statementSubField.key], subResolved.text)}
              />
            ) : (
              <AppText style={styles.statementSub} numberOfLines={1}>
                {`${statementSubField.label}: ${cleanBidiDisplay(subResolved.text)}`}
              </AppText>
            )
          ) : null}
        </View>
        <View style={styles.trailingWrap}>
          {mainResolved.moneyAmount !== null ? (
            <FinancialValue
              amount={mainResolved.moneyAmount}
              currency="ج.م"
              level="inline"
              tone={mainResolved.moneyAmount < 0 ? 'negative' : 'default'}
            />
          ) : statementMoneyField.format === 'badge' ? (
            <AppBadge
              label={mainResolved.text}
              tone={resolveBadgeTone(row[statementMoneyField.key], mainResolved.text)}
            />
          ) : (
            <AppText
              numeric={isMainNumeric}
              style={[
                styles.metaText,
                isMainNumeric && textLtr,
                (mainResolved.text.startsWith('-') || mainResolved.text.startsWith('−')) && { color: c.danger },
              ]}
              numberOfLines={1}
            >
              {isMainNumeric ? `\u2066${mainResolved.text}\u2069` : cleanBidiDisplay(mainResolved.text)}
            </AppText>
          )}
          {onPress ? <AppIcon name={chevronForwardIcon()} size={16} color={c.textMuted} /> : null}
        </View>
      </View>
    );

    if (!onPress) return compactContent;
    return (
      <Pressable onPress={onPress} accessibilityRole="button">
        {compactContent}
      </Pressable>
    );
  }

  const content = (
    <View
      style={[styles.row, isLast && { borderBottomWidth: 0 }]}
      accessibilityLabel={`${title}${metaResolved ? `، ${metaResolved.text}` : ''}`}
    >
      <View style={styles.identity}>
        <AppText style={styles.title} numberOfLines={2}>
          {title}
        </AppText>
        <View style={styles.trailingWrap}>
          {metaResolved ? (
            metaResolved.moneyAmount !== null ? (
              <FinancialValue
                amount={metaResolved.moneyAmount}
                currency="ج.م"
                level="inline"
                tone={metaResolved.moneyAmount < 0 ? 'negative' : 'default'}
              />
            ) : (
              <AppText
                numeric
                style={[
                  styles.metaText,
                  (metaResolved.text.startsWith('-') || metaResolved.text.startsWith('−')) && { color: c.danger },
                ]}
                numberOfLines={1}
              >
                {metaResolved.text}
              </AppText>
            )
          ) : null}
          {onPress ? <AppIcon name={chevronForwardIcon()} size={16} color={c.textMuted} /> : null}
        </View>
      </View>

      {secondary.length > 0 ? (
        <View style={styles.fieldGrid}>
          {secondary.map((field) => {
            const resolved = resolveFieldRender(row, field);
            if (field.format === 'badge') {
              return (
                <View key={field.key} style={styles.field}>
                  <AppText style={styles.label} numberOfLines={1}>
                    {field.label}
                  </AppText>
                  <View style={{ alignSelf: 'flex-start' }}>
                    <AppBadge
                      label={resolved.text}
                      tone={resolveBadgeTone(row[field.key], resolved.text)}
                      dot
                    />
                  </View>
                </View>
              );
            }
            if (resolved.moneyAmount !== null) {
              return (
                <View key={field.key} style={styles.field}>
                  <AppText style={styles.label} numberOfLines={1}>
                    {field.label}
                  </AppText>
                  <FinancialValue
                    amount={resolved.moneyAmount}
                    currency="ج.م"
                    level="inline"
                    align="start"
                    tone={resolved.moneyAmount < 0 ? 'negative' : 'default'}
                  />
                </View>
              );
            }
            const isNumeric =
              field.format === 'money' ||
              field.format === 'number' ||
              field.format === 'percent' ||
              field.format === 'ratio_percent';
            const isNegative =
              isNumeric && (resolved.text.startsWith('-') || resolved.text.startsWith('−'));
            return (
              <View key={field.key} style={styles.field}>
                <AppText style={styles.label} numberOfLines={1}>
                  {field.label}
                </AppText>
                <AppText
                  numeric={isNumeric}
                  style={[styles.value, textStart, isNegative && { color: c.danger }]}
                  numberOfLines={2}
                >
                  {isNumeric && resolved.text !== '—' && resolved.text !== 'غير متاح'
                    ? `\u2066${resolved.text}\u2069`
                    : cleanBidiDisplay(resolved.text)}
                </AppText>
              </View>
            );
          })}
        </View>
      ) : null}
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
  const isTablet = width >= 640;
  const c = useColors();
  const styles = useMemo(() => createStyles(c, isTablet), [c, isTablet]);

  if (!rows.length) return null;

  return (
    <View style={styles.section}>
      <AppSectionHeader
        title={section.title}
        action={<AppBadge label={numberText(rows.length)} tone="neutral" />}
      />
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
              isLast={index === rows.length - 1}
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
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      backgroundColor: c.surface,
    },
    row: {
      gap: spacing.sm,
      paddingHorizontal: spacing.md + 2,
      paddingVertical: spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.borderSubtle,
    },
    statementRow: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      paddingHorizontal: spacing.md + 2,
      paddingVertical: spacing.sm + 4,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.borderSubtle,
    },
    statementIdentity: {
      flex: 1,
      gap: 3,
      alignItems: 'flex-start',
    },
    statementSub: {
      ...textStart,
      color: c.textMuted,
      fontFamily: fonts.medium,
      fontSize: typography.caption,
    },
    identity: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    trailingWrap: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs + 2,
      flexShrink: 0,
    },
    title: {
      ...textStart,
      flex: 1,
      color: c.text,
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: typography.body,
    },
    metaText: {
      color: c.text,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      fontSize: typography.body,
    },
    fieldGrid: {
      ...flexRow,
      flexWrap: 'wrap',
      gap: spacing.sm,
      paddingTop: spacing.xs,
    },
    field: {
      minWidth: tablet ? '22%' : '46%',
      flex: 1,
      gap: 3,
      paddingVertical: spacing.xxs + 2,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.control,
      backgroundColor: c.surfaceMuted,
    },
    label: {
      ...textStart,
      color: c.textCaption,
      fontFamily: fonts.medium,
      fontSize: typography.micro,
    },
    value: {
      color: c.text,
      fontFamily: fonts.bold,
      fontSize: typography.small,
    },
  });
}
