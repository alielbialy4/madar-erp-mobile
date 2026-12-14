import React from 'react';
import { StyleSheet, View } from 'react-native';
import { FinancialValue } from '@/components/madar/FinancialValue';
import { Text } from '@/components/ui/AppText';
import { elevation } from '@/constants/elevation';
import { fonts } from '@/constants/fonts';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useColors } from '@/hooks/useColors';
import { SurfaceProvider } from '@/providers/SurfaceContext';
import { numberText } from '@/utils/format';
import { DashboardSection } from './DashboardSection';
import type { KpiTone } from './dashboardStyles';

type BarItem = { label: string; value: number };

type Props = {
  title: string;
  hint?: string;
  data: BarItem[];
  icon?: string;
  iconTone?: KpiTone;
  currency?: string;
};

export function DashboardBarChart({
  title,
  hint,
  data,
  icon = 'bar-chart',
  iconTone = 'accent',
  currency = 'ج.م',
}: Props) {
  const c = useColors();
  if (!data.length) return null;
  const max = Math.max(...data.map((item) => Math.abs(item.value)), 1);
  const total = data.reduce((sum, item) => sum + Math.max(0, item.value), 0);

  return (
    <DashboardSection
      title={title}
      hint={hint}
      icon={icon}
      iconTone={iconTone}
      badge={`${data.length}`}
      badgeTone="neutral"
    >
      <SurfaceProvider tier="light">
        <View
          style={[
            styles.surface,
            { backgroundColor: c.surface, borderColor: c.borderSubtle },
            elevation(c, 'sm'),
          ]}
        >
          {data.map((item, index) => {
            const pct = total > 0 && item.value > 0 ? (item.value / total) * 100 : 0;
            const isTop = index === 0 && item.value > 0;
            return (
              <View
                key={`${item.label}-${index}`}
                style={[
                  styles.row,
                  index < data.length - 1 && {
                    borderBottomColor: c.borderSubtle,
                    borderBottomWidth: 1,
                  },
                ]}
              >
                <View
                  style={[
                    styles.rankPill,
                    {
                      backgroundColor: isTop ? c.softPrimary : c.surfaceMuted,
                      borderColor: isTop ? c.softPrimaryBorder : c.borderSubtle,
                    },
                  ]}
                >
                  <Text
                    numeric
                    translate={false}
                    style={[styles.rankText, { color: isTop ? c.accent : c.textMuted }]}
                  >
                    {index + 1}
                  </Text>
                </View>

                <View style={styles.copy}>
                  <View style={styles.labelRow}>
                    <Text style={[styles.label, { color: c.text }]} numberOfLines={1}>
                      {item.label}
                    </Text>
                    <View style={styles.valueCluster}>
                      {pct > 0 ? (
                        <Text
                          numeric
                          translate={false}
                          style={[styles.shareText, { color: c.textMuted }]}
                        >
                          {`${numberText(Number(pct.toFixed(1)))}%`}
                        </Text>
                      ) : null}
                      <FinancialValue
                        amount={item.value}
                        currency={currency}
                        level="inline"
                        tone={item.value < 0 ? 'negative' : 'default'}
                        align="end"
                      />
                    </View>
                  </View>

                  <View style={[styles.track, { backgroundColor: c.surfaceMuted }]}>
                    <View
                      style={[
                        styles.fill,
                        {
                          width: `${Math.max(
                            item.value !== 0 ? 4 : 0,
                            (Math.abs(item.value) / max) * 100,
                          )}%`,
                          backgroundColor:
                            item.value < 0
                              ? c.danger
                              : isTop
                                ? c.chartPrimary
                                : c.accent,
                        },
                      ]}
                    />
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      </SurfaceProvider>
    </DashboardSection>
  );
}

const styles = StyleSheet.create({
  surface: {
    borderRadius: radius.xxl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  row: {
    ...flexRow,
    minHeight: 60,
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  rankPill: {
    width: 28,
    height: 28,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rankText: {
    fontSize: 11.5,
    fontFamily: fonts.bold,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 7,
  },
  labelRow: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  label: {
    ...textStart,
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.bold,
    fontSize: typography.small,
  },
  valueCluster: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs + 2,
    flexShrink: 0,
  },
  shareText: {
    ...textLtr,
    fontSize: 11,
    fontFamily: fonts.bold,
  },
  track: {
    height: 6,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radius.pill,
  },
});
