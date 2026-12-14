import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppBadge, AppButton, AppText } from '@/components/ui';
import { MadarSurface } from '@/components/madar';
import { AppEmptyState, AppLoadingState } from '@/components/feedback';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useColors } from '@/hooks/useColors';
import { numberText } from '@/utils/format';
import { ReportSectionHeader } from './ReportKpiRow';

export type ReportColumnDef = {
  key: string;
  label: string;
  align?: 'start' | 'end';
  render?: (value: unknown, row: Record<string, unknown>, rowIndex: number) => React.ReactNode;
};

type Props = {
  title: string;
  description?: string;
  columns: ReportColumnDef[];
  rows: Record<string, unknown>[];
  loading?: boolean;
  emptyMessage?: string;
  page: number;
  perPage: number;
  total: number;
  onPageChange: (page: number) => void;
};

function renderCellContent(
  col: ReportColumnDef,
  row: Record<string, unknown>,
  rowIndex: number,
  textColor: string,
): React.ReactNode {
  const raw = row[col.key];
  if (col.render) {
    const rendered = col.render(raw, row, rowIndex);
    if (typeof rendered === 'string' || typeof rendered === 'number') {
      return (
        <AppText
          style={[
            col.align === 'end' ? textLtr : textStart,
            { color: textColor, fontFamily: fonts.bold, fontSize: typography.small },
          ]}
        >
          {rendered}
        </AppText>
      );
    }
    return rendered;
  }
  const text = raw == null || raw === '' ? '—' : String(raw);
  return (
    <AppText
      style={[
        col.align === 'end' ? textLtr : textStart,
        { color: textColor, fontFamily: fonts.bold, fontSize: typography.small },
      ]}
    >
      {text}
    </AppText>
  );
}

export function ReportTableSection({
  title,
  description,
  columns,
  rows,
  loading,
  emptyMessage = 'لا توجد نتائج',
  page,
  perPage,
  total,
  onPageChange,
}: Props) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const tablet = width >= 640;
  const lastPage = Math.max(1, Math.ceil(total / perPage));
  const [primaryCol, ...secondaryCols] = columns;

  return (
    <View style={{ gap: spacing.sm }}>
      <ReportSectionHeader
        title={title}
        description={description}
        right={<AppBadge label={numberText(total || rows.length)} tone="neutral" />}
      />
      {loading && !rows.length ? <AppLoadingState /> : null}
      {!loading && !rows.length ? <AppEmptyState title={emptyMessage} /> : null}
      {rows.length > 0 ? (
        <MadarSurface padded={false} style={{ overflow: 'hidden' }}>
          {rows.map((row, index) => {
            const seq = (page - 1) * perPage + index + 1;
            const isLast = index === rows.length - 1;
            const primaryRaw = primaryCol ? row[primaryCol.key] : undefined;
            const primaryTitle =
              primaryCol && primaryCol.render
                ? primaryCol.render(primaryRaw, row, index)
                : primaryRaw == null || primaryRaw === ''
                  ? '—'
                  : String(primaryRaw);

            return (
              <View
                key={`${String(row.id ?? row.product_id ?? 'row')}-${page}-${index}`}
                style={{
                  gap: spacing.sm,
                  paddingHorizontal: spacing.md + 2,
                  paddingVertical: spacing.md,
                  borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
                  borderBottomColor: c.borderSubtle,
                }}
              >
                <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
                  <View style={{ flex: 1 }}>
                    {typeof primaryTitle === 'string' || typeof primaryTitle === 'number' ? (
                      <AppText
                        style={{
                          ...textStart,
                          color: c.text,
                          fontFamily: fonts.bold,
                          fontSize: typography.body,
                        }}
                        numberOfLines={2}
                      >
                        {primaryTitle}
                      </AppText>
                    ) : (
                      primaryTitle
                    )}
                  </View>
                  <AppBadge label={`\u2066#${seq}\u2069`} tone="neutral" />
                </View>

                {secondaryCols.length > 0 ? (
                  <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
                    {secondaryCols.map((col) => (
                      <View
                        key={col.key}
                        style={{
                          minWidth: tablet ? '22%' : '46%',
                          flex: 1,
                          gap: 3,
                          paddingVertical: spacing.xxs + 2,
                          paddingHorizontal: spacing.sm,
                          borderRadius: radius.control,
                          backgroundColor: c.surfaceMuted,
                          alignItems: 'flex-start',
                        }}
                      >
                        <AppText
                          style={{
                            ...textStart,
                            color: c.textCaption,
                            fontFamily: fonts.medium,
                            fontSize: typography.micro,
                          }}
                          numberOfLines={1}
                        >
                          {col.label}
                        </AppText>
                        <View style={{ alignSelf: 'stretch', alignItems: 'flex-start' }}>
                          {renderCellContent(col, row, index, c.text)}
                        </View>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
        </MadarSurface>
      ) : null}

      {total > perPage ? (
        <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
          <AppButton
            title="السابق"
            variant="secondary"
            size="sm"
            disabled={page <= 1 || loading}
            onPress={() => onPageChange(page - 1)}
          />
          <AppText numeric translate={false} style={[textLtr, { color: c.textMuted, fontFamily: fonts.bold }]}>
            {`\u2066${page} / ${lastPage}\u2069`}
          </AppText>
          <AppButton
            title="التالي"
            variant="secondary"
            size="sm"
            disabled={page >= lastPage || loading}
            onPress={() => onPageChange(page + 1)}
          />
        </View>
      ) : null}
    </View>
  );
}
