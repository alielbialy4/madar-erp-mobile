import React, { useCallback, useMemo, useState } from 'react';
import { LayoutChangeEvent, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppBadge, AppText as Text } from '@/components/ui';
import { elevation } from '@/constants/elevation';
import { useColors } from '@/hooks/useColors';
import { SurfaceProvider } from '@/providers/SurfaceContext';
import { contentAreaRtl, flexRow, textCenter, textEnd, textLtr, textStart } from '@/constants/layout';
import { spacing, radius } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { DashboardSection } from './DashboardSection';
import type { KpiTone } from './dashboardStyles';

export type DashboardTableColumn = {
  key: string;
  label: string;
  align?: 'start' | 'center' | 'end';
  width?: number;
  flex?: number;
};

export type DashboardTableRow = Record<string, React.ReactNode>;

type Props = {
  title: string;
  hint?: string;
  icon?: string;
  iconTone?: KpiTone;
  badge?: string;
  badgeTone?: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  action?: React.ReactNode;
  columns: DashboardTableColumn[];
  rows: DashboardTableRow[];
  emptyMessage?: string;
  footerHint?: string;
  onRowPress?: (row: DashboardTableRow, index: number) => void;
};

const COMPACT_CARD_BREAKPOINT = 520;
const FLEX_UNIT_BASE_PX = 148;

function resolveColumnWidths(columns: DashboardTableColumn[], containerWidth: number): {
  widths: number[];
  tableWidth: number;
} {
  if (columns.length === 0) return { widths: [], tableWidth: containerWidth };

  const baseWidths = columns.map((col) =>
    col.width ? Math.max(col.width, 76) : Math.max(Math.round(FLEX_UNIT_BASE_PX * (col.flex ?? 1)), 120),
  );
  const baseTotal = baseWidths.reduce((sum, w) => sum + w, 0);
  const tableWidth = Math.max(containerWidth, baseTotal);

  if (tableWidth <= baseTotal) {
    return { widths: baseWidths, tableWidth: baseTotal };
  }

  const scale = tableWidth / baseTotal;
  const widths = baseWidths.map((w) => Math.floor(w * scale));
  const diff = tableWidth - widths.reduce((sum, w) => sum + w, 0);
  if (diff !== 0) {
    const primaryFlexIdx = columns.findIndex((col) => !col.width);
    const targetIdx = primaryFlexIdx >= 0 ? primaryFlexIdx : 0;
    widths[targetIdx] += diff;
  }

  return { widths, tableWidth };
}

export function DashboardDataTable({
  title,
  hint,
  icon = 'table-chart',
  iconTone = 'info',
  badge,
  badgeTone = 'neutral',
  action,
  columns,
  rows,
  emptyMessage = 'لا توجد بيانات.',
  footerHint,
  onRowPress,
}: Props) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const [containerWidth, setContainerWidth] = useState(0);

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0) setContainerWidth(w);
  }, []);

  const useMobileCards =
    containerWidth > 0 && containerWidth < COMPACT_CARD_BREAKPOINT && columns.length >= 3;

  const { widths: columnWidths, tableWidth } = useMemo(
    () => resolveColumnWidths(columns, containerWidth),
    [columns, containerWidth],
  );
  const scrollable = !useMobileCards && containerWidth > 0 && tableWidth > containerWidth + 1;

  const renderCellValue = (col: DashboardTableColumn, content: React.ReactNode, forceStart?: boolean) => {
    const align = forceStart ? 'start' : col.align;
    if (typeof content === 'string' || typeof content === 'number') {
      return (
        <Text
          style={[
            styles.cellText,
            align === 'center' && styles.cellTextCenter,
            align === 'end' && styles.cellTextEnd,
          ]}
          numberOfLines={2}
        >
          {String(content)}
        </Text>
      );
    }
    return (
      <View
        style={[
          styles.cellSlot,
          align === 'center' && styles.cellSlotCenter,
          align === 'end' && styles.cellSlotEnd,
        ]}
      >
        {content}
      </View>
    );
  };

  const renderCell = (
    col: DashboardTableColumn,
    width: number,
    content: React.ReactNode,
    header?: boolean,
  ) => (
    <View
      key={col.key}
      style={[
        header ? styles.headerCell : styles.cell,
        { width },
        col.align === 'center' && styles.cellCenter,
        col.align === 'end' && styles.cellEnd,
      ]}
    >
      {header ? (
        <Text
          style={[
            styles.headerText,
            col.align === 'center' && styles.headerTextCenter,
            col.align === 'end' && styles.headerTextEnd,
          ]}
          numberOfLines={2}
        >
          {col.label}
        </Text>
      ) : (
        renderCellValue(col, content)
      )}
    </View>
  );

  const mobileCardsBody = (
    <View style={styles.mobileList}>
      {rows.length === 0 ? (
        <View style={styles.empty}>
          <Text style={[styles.emptyText, { color: c.textMuted }]}>{emptyMessage}</Text>
        </View>
      ) : (
        rows.map((row, rowIdx) => {
          const primaryCol = columns[0];
          const secondaryCols = columns.slice(1);
          const cardBody = (
            <View
              style={[
                styles.mobileCardRow,
                { borderBottomColor: c.borderSubtle },
                rowIdx === rows.length - 1 && { borderBottomWidth: 0 },
              ]}
            >
              {primaryCol ? (
                <View style={styles.mobilePrimaryRow}>
                  {renderCellValue(primaryCol, row[primaryCol.key], true)}
                </View>
              ) : null}
              <View style={styles.mobileMetricsGrid}>
                {secondaryCols.map((col) => (
                  <View key={col.key} style={styles.mobileMetricCell}>
                    <Text style={styles.mobileMetricLabel} numberOfLines={1}>
                      {col.label}
                    </Text>
                    <View style={styles.mobileMetricValue}>
                      {typeof row[col.key] === 'string' || typeof row[col.key] === 'number' ? (
                        <Text
                          style={[
                            styles.cellText,
                            col.align === 'end' && { writingDirection: 'ltr', fontFamily: fonts.bold },
                          ]}
                          numberOfLines={1}
                        >
                          {String(row[col.key])}
                        </Text>
                      ) : (
                        <View style={styles.mobileCustomSlot}>{row[col.key]}</View>
                      )}
                    </View>
                  </View>
                ))}
              </View>
            </View>
          );

          return onRowPress ? (
            <Pressable
              key={`mrow-${rowIdx}`}
              onPress={() => onRowPress(row, rowIdx)}
              accessibilityRole="button"
              style={({ pressed }) => pressed && { backgroundColor: c.surfaceMuted }}
            >
              {cardBody}
            </Pressable>
          ) : (
            <React.Fragment key={`mrow-${rowIdx}`}>{cardBody}</React.Fragment>
          );
        })
      )}
    </View>
  );

  const tableBody = (
    <View style={[styles.table, { width: tableWidth }]}>
      <View style={[styles.headerRow, { borderBottomColor: c.border, backgroundColor: c.surfaceSecondary }]}>
        {columns.map((col, idx) => renderCell(col, columnWidths[idx], col.label, true))}
      </View>
      {rows.length === 0 ? (
        <View style={styles.empty}>
          <Text style={[styles.emptyText, { color: c.textMuted }]}>{emptyMessage}</Text>
        </View>
      ) : (
        rows.map((row, rowIdx) => {
          const zebraBg = rowIdx % 2 === 1 ? c.background : c.surface;
          const rowView = (
            <View
              style={[
                styles.dataRow,
                { borderBottomColor: c.borderSubtle, backgroundColor: zebraBg },
                rowIdx === rows.length - 1 && { borderBottomWidth: 0 },
              ]}
            >
              {columns.map((col, idx) => renderCell(col, columnWidths[idx], row[col.key]))}
            </View>
          );
          return onRowPress ? (
            <Pressable
              key={`row-${rowIdx}`}
              onPress={() => onRowPress(row, rowIdx)}
              accessibilityRole="button"
              style={({ pressed }) => pressed && { opacity: 0.88 }}
            >
              {rowView}
            </Pressable>
          ) : (
            <React.Fragment key={`row-${rowIdx}`}>{rowView}</React.Fragment>
          );
        })
      )}
    </View>
  );

  return (
    <DashboardSection
      title={title}
      hint={hint}
      icon={icon}
      iconTone={iconTone}
      badge={badge}
      badgeTone={badgeTone}
      action={action}
    >
      <View onLayout={onLayout} style={styles.wrap}>
        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.borderSubtle }, elevation(c, 'sm')]}>
          {useMobileCards ? (
            mobileCardsBody
          ) : scrollable ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
              {tableBody}
            </ScrollView>
          ) : (
            tableBody
          )}
          {footerHint ? (
            <View style={[styles.footer, { borderTopColor: c.borderSubtle, backgroundColor: c.surfaceMuted }]}>
              <Text style={[styles.footerText, { color: c.textMuted }]}>{footerHint}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </DashboardSection>
  );
}

export function StockStatusBadge({ quantity, outOfStock }: { quantity: number; outOfStock?: boolean }) {
  const isOut = outOfStock ?? quantity <= 0;
  const label = isOut ? 'نفد' : 'منخفض';
  const tone = isOut ? 'danger' : 'warning';
  return <AppBadge label={label} tone={tone} />;
}

function createStyles(c: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    wrap: {
      width: '100%',
    },
    card: {
      borderRadius: radius.xxl,
      borderWidth: 1,
      overflow: 'hidden',
      width: '100%',
    },
    scrollContent: {
      flexGrow: 1,
    },
    table: {
      ...contentAreaRtl,
    },
    headerRow: {
      ...flexRow,
      borderBottomWidth: 1,
      alignItems: 'center',
      width: '100%',
    },
    dataRow: {
      ...flexRow,
      borderBottomWidth: 1,
      alignItems: 'center',
      minHeight: 54,
      width: '100%',
    },
    headerCell: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 3,
      flexShrink: 0,
      justifyContent: 'center',
    },
    cell: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 2,
      flexShrink: 0,
      justifyContent: 'center',
    },
    cellCenter: { alignItems: 'center' },
    cellEnd: { alignItems: 'flex-end' },
    cellSlot: {
      width: '100%',
      alignItems: 'flex-start',
    },
    cellSlotCenter: {
      alignItems: 'center',
    },
    cellSlotEnd: {
      alignItems: 'flex-end',
    },
    headerText: {
      ...textStart,
      width: '100%',
      fontSize: typography.caption,
      fontFamily: fonts.bold,
      color: c.textSecondary,
      lineHeight: 16,
    },
    headerTextCenter: {
      ...textCenter,
    },
    headerTextEnd: {
      ...textEnd,
    },
    cellText: {
      ...textStart,
      width: '100%',
      fontSize: typography.small,
      fontFamily: fonts.medium,
      color: c.text,
      lineHeight: 19,
    },
    cellTextCenter: {
      ...textCenter,
    },
    cellTextEnd: {
      ...textLtr,
      fontFamily: fonts.bold,
    },
    mobileList: {
      ...contentAreaRtl,
      width: '100%',
    },
    mobileCardRow: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      borderBottomWidth: 1,
      gap: spacing.sm + 2,
    },
    mobilePrimaryRow: {
      width: '100%',
    },
    mobileMetricsGrid: {
      ...flexRow,
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    mobileMetricCell: {
      flexGrow: 1,
      flexBasis: '46%',
      minWidth: 120,
      backgroundColor: c.surfaceMuted,
      borderRadius: radius.md,
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: spacing.xs + 3,
      gap: 3,
    },
    mobileMetricLabel: {
      ...textStart,
      fontSize: 11,
      fontFamily: fonts.medium,
      color: c.textMuted,
    },
    mobileMetricValue: {
      alignItems: 'flex-start',
    },
    mobileCustomSlot: {
      alignSelf: 'flex-start',
    },
    empty: {
      padding: spacing.xl,
      alignItems: 'center',
    },
    emptyText: {
      fontSize: typography.small,
      fontFamily: fonts.regular,
      textAlign: 'center',
    },
    footer: {
      borderTopWidth: 1,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    footerText: {
      fontSize: 11.5,
      fontFamily: fonts.medium,
      textAlign: 'center',
      width: '100%',
    },
  });
}
