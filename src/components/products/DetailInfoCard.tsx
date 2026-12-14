import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { DashboardSection } from '@/components/dashboard/DashboardSection';
import { ProductInsightsMetric } from './ProductInsightsMetric';
import type { DetailField } from './productDetailSections';
import { spacing } from '@/constants/spacing';
import { flexRow } from '@/constants/layout';

type Props = {
  title: string;
  icon: string;
  hint?: string;
  fields: DetailField[];
  columns?: 1 | 2;
  variant?: 'card' | 'flat';
  children?: React.ReactNode;
};

function MetricsGrid({
  fields,
  columns,
}: {
  fields: DetailField[];
  columns: 1 | 2;
}) {
  const { width } = useWindowDimensions();
  const useMultiCol = columns === 2 || fields.length > 1;
  const isTablet = width >= 900;

  return (
    <View style={[styles.grid, useMultiCol && styles.gridMulti]}>
      {fields.map((f) => (
        <View
          key={f.label}
          style={[
            styles.cell,
            useMultiCol && (isTablet ? styles.cellTablet : styles.cellPhone),
            fields.length === 1 && styles.cellFull,
          ]}
        >
          <ProductInsightsMetric label={f.label} value={f.value} kind={f.kind} tone={f.tone} compact />
        </View>
      ))}
    </View>
  );
}

export function DetailInfoCard({
  title,
  icon,
  hint,
  fields,
  columns = 1,
  variant = 'card',
  children,
}: Props) {
  if (!fields.length && !children) return null;

  const body = (
    <>
      {fields.length > 0 ? <MetricsGrid fields={fields} columns={columns} /> : null}
      {children ? <View style={styles.children}>{children}</View> : null}
    </>
  );

  if (variant === 'flat') {
    return <View style={styles.flatWrap}>{body}</View>;
  }

  return (
    <DashboardSection title={title} hint={hint} icon={icon} iconTone="info">
      {body}
    </DashboardSection>
  );
}

const styles = StyleSheet.create({
  flatWrap: { gap: spacing.sm },
  grid: { gap: spacing.sm },
  gridMulti: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  cell: { width: '100%' },
  cellPhone: { width: 'auto', flexGrow: 1, flexBasis: '46%', minWidth: 144 },
  cellTablet: { width: 'auto', flexGrow: 1, flexBasis: '22%', minWidth: 176 },
  cellFull: { width: '100%', flexBasis: '100%' },
  children: { gap: spacing.sm, paddingTop: spacing.xs },
});
