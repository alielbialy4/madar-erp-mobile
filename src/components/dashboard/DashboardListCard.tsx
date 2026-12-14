import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppBadge } from '@/components/ui';
import { AppIcon } from '@/components/ui/AppIcon';
import { FinancialValue } from '@/components/madar';
import { useColors } from '@/hooks/useColors';
import { SurfaceProvider } from '@/providers/SurfaceContext';
import { elevation } from '@/constants/elevation';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { chevronForwardIcon } from '@/utils/rtl';
import { createDashboardStyles } from './dashboardStyles';
import { DashboardSection } from './DashboardSection';
import type { KpiTone } from './dashboardStyles';
import { Text } from '@/components/ui/AppText';

type IconName = Parameters<typeof AppIcon>[0]['name'];
type BadgeTone = 'default' | 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'outline';

export type ListItem = {
  id: string;
  title: string;
  subtitle?: string;
  detail?: string;
  meta?: string;
  amount?: number | string | null;
  currency?: string;
  badge?: string;
  badgeTone?: BadgeTone;
  inlineBadge?: string;
  inlineBadgeTone?: BadgeTone;
  icon?: string;
  iconTone?: KpiTone;
  onPress?: () => void;
};

export type ListSummaryItem = {
  label: string;
  value: string;
  tone?: 'default' | 'positive' | 'negative';
};

type Props = {
  title: string;
  hint?: string;
  sectionIcon?: string;
  badge?: string;
  badgeTone?: BadgeTone;
  headerAction?: React.ReactNode;
  summaryFooter?: ListSummaryItem[];
  items: ListItem[];
  emptyMessage: string;
};

export function DashboardListCard({
  title,
  hint,
  sectionIcon = 'list-bullets',
  badge,
  badgeTone = 'neutral',
  headerAction,
  summaryFooter,
  items,
  emptyMessage,
}: Props) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const compactRow = width < 560;
  const ds = useMemo(() => createDashboardStyles(c), [c]);

  const iconPalette = (tone: KpiTone) => {
    switch (tone) {
      case 'success':
        return { bg: c.softSuccess, border: c.softSuccessBorder, fg: c.success };
      case 'warning':
        return { bg: c.softWarning, border: c.softWarningBorder, fg: c.warning };
      case 'danger':
        return { bg: c.softDanger, border: c.softDangerBorder, fg: c.danger };
      case 'info':
      case 'accent':
        return { bg: c.softPrimary, border: c.softPrimaryBorder, fg: c.accent };
      default:
        return { bg: c.surfaceSecondary, border: c.borderSubtle, fg: c.textSecondary };
    }
  };

  return (
    <DashboardSection
      title={title}
      hint={hint}
      icon={sectionIcon}
      badge={badge}
      badgeTone={badgeTone}
      action={headerAction}
    >
      <SurfaceProvider tier="light">
        <View
          style={[
            ds.surfaceCard,
            { backgroundColor: c.surface, borderColor: c.border },
            elevation(c, 'sm'),
          ]}
        >
          {items.length === 0 ? (
            <View style={ds.emptyBox}>
              <Text style={[ds.emptyText, { color: c.textMuted }]}>{emptyMessage}</Text>
            </View>
          ) : (
            items.slice(0, 8).map((item, index) => {
              const tone = item.iconTone ?? 'neutral';
              const iconColors = iconPalette(tone);
              const isLast = index === Math.min(items.length, 8) - 1;
              const rowContent = compactRow ? (
                <View
                  style={[
                    styles.rowCompact,
                    { borderBottomColor: c.borderSubtle },
                    isLast && !summaryFooter?.length && { borderBottomWidth: 0 },
                  ]}
                >
                  <View style={styles.compactTop}>
                    <View
                      style={[
                        styles.iconWellCompact,
                        {
                          backgroundColor: iconColors.bg,
                          borderColor: iconColors.border,
                        },
                      ]}
                    >
                      <AppIcon
                        name={(item.icon ?? 'receipt') as IconName}
                        size={18}
                        weight="duotone"
                        color={iconColors.fg}
                      />
                    </View>
                    <View style={styles.compactIdentity}>
                      <Text
                        style={[styles.title, { color: c.text }]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.82}
                      >
                        {item.title}
                      </Text>
                      {item.subtitle ? (
                        <Text style={[styles.subtitle, { color: c.textSecondary }]} numberOfLines={2}>
                          {item.subtitle}
                        </Text>
                      ) : null}
                    </View>
                    {item.inlineBadge ? (
                      <AppBadge
                        label={item.inlineBadge}
                        tone={item.inlineBadgeTone ?? 'neutral'}
                      />
                    ) : null}
                  </View>

                  <View style={[styles.compactBottom, { borderTopColor: c.borderSubtle }]}>
                    <View style={styles.compactMetaCluster}>
                      {item.detail ? (
                        <View style={styles.detailRow}>
                          <AppIcon name="schedule" size={12} color={c.textCaption} />
                          <Text style={[styles.detailText, { color: c.textMuted }]} numberOfLines={1}>
                            {item.detail}
                          </Text>
                        </View>
                      ) : null}
                      {item.badge ? <AppBadge label={item.badge} tone={item.badgeTone ?? 'neutral'} /> : null}
                    </View>

                    <View style={styles.compactAmountCluster}>
                      {item.amount != null ? (
                        <FinancialValue
                          amount={item.amount}
                          currency={item.currency}
                          level="value"
                          align="end"
                        />
                      ) : item.meta ? (
                        <Text style={[styles.metaValue, { color: c.text }]}>{item.meta}</Text>
                      ) : null}
                      {item.onPress ? (
                        <AppIcon name={chevronForwardIcon()} size={16} color={c.textCaption} weight="bold" />
                      ) : null}
                    </View>
                  </View>
                </View>
              ) : (
                <View
                  style={[
                    styles.row,
                    { borderBottomColor: c.borderSubtle },
                    isLast && !summaryFooter?.length && { borderBottomWidth: 0 },
                  ]}
                >
                  <View
                    style={[
                      styles.iconWell,
                      {
                        backgroundColor: iconColors.bg,
                        borderColor: iconColors.border,
                      },
                    ]}
                  >
                    <AppIcon
                      name={(item.icon ?? 'receipt') as IconName}
                      size={20}
                      weight="duotone"
                      color={iconColors.fg}
                    />
                  </View>

                  <View style={styles.body}>
                    <View style={styles.titleRow}>
                      <Text style={[styles.title, { color: c.text }]} numberOfLines={1}>
                        {item.title}
                      </Text>
                      {item.inlineBadge ? (
                        <AppBadge
                          label={item.inlineBadge}
                          tone={item.inlineBadgeTone ?? 'neutral'}
                        />
                      ) : null}
                    </View>
                    {item.subtitle ? (
                      <Text style={[styles.subtitle, { color: c.textSecondary }]} numberOfLines={1}>
                        {item.subtitle}
                      </Text>
                    ) : null}
                    {item.detail ? (
                      <View style={styles.detailRow}>
                        <AppIcon name="schedule" size={12} color={c.textCaption} />
                        <Text style={[styles.detailText, { color: c.textMuted }]} numberOfLines={1}>
                          {item.detail}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.trailingCluster}>
                    {item.amount != null ? (
                      <FinancialValue
                        amount={item.amount}
                        currency={item.currency}
                        level="value"
                        align="end"
                      />
                    ) : item.meta ? (
                      <Text style={[styles.metaValue, { color: c.text }]}>{item.meta}</Text>
                    ) : null}
                    {item.badge ? <AppBadge label={item.badge} tone={item.badgeTone ?? 'neutral'} /> : null}
                  </View>

                  {item.onPress ? (
                    <AppIcon name={chevronForwardIcon()} size={16} color={c.textCaption} weight="bold" />
                  ) : null}
                </View>
              );
              return item.onPress ? (
                <Pressable
                  key={item.id}
                  onPress={item.onPress}
                  accessibilityRole="button"
                  accessibilityLabel={item.title}
                  style={({ pressed }) => pressed && { backgroundColor: c.pressedSurface }}
                >
                  {rowContent}
                </Pressable>
              ) : (
                <React.Fragment key={item.id}>{rowContent}</React.Fragment>
              );
            })
          )}

          {summaryFooter?.length ? (
            <View
              style={[
                styles.summaryFooter,
                { backgroundColor: c.surfaceSecondary, borderTopColor: c.border },
              ]}
            >
              {summaryFooter.map((stat, idx) => (
                <React.Fragment key={`${stat.label}-${idx}`}>
                  {idx > 0 ? (
                    <View style={[styles.summaryDividerBar, { backgroundColor: c.borderStrong }]} />
                  ) : null}
                  <View style={styles.summaryCell}>
                    <Text style={[styles.summaryLabel, { color: c.textMuted }]} numberOfLines={1}>
                      {stat.label}
                    </Text>
                    <Text
                      numeric
                      style={[
                        styles.summaryValue,
                        {
                          color:
                            stat.tone === 'positive'
                              ? c.success
                              : stat.tone === 'negative'
                                ? c.danger
                                : c.text,
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {stat.value}
                    </Text>
                  </View>
                </React.Fragment>
              ))}
            </View>
          ) : null}
        </View>
      </SurfaceProvider>
    </DashboardSection>
  );
}

const styles = StyleSheet.create({
  row: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowCompact: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    gap: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  compactTop: {
    ...flexRow,
    alignItems: 'flex-start',
    gap: spacing.sm + 2,
  },
  compactIdentity: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  compactBottom: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: spacing.xs + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  compactMetaCluster: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
    flex: 1,
    minWidth: 0,
  },
  compactAmountCluster: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 0,
  },
  iconWell: {
    width: 42,
    height: 42,
    borderRadius: radius.card,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  iconWellCompact: {
    width: 36,
    height: 36,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  titleRow: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
  title: {
    ...textStart,
    fontSize: typography.rowPrimary,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  subtitle: {
    ...textStart,
    fontSize: typography.small,
    fontFamily: fonts.medium,
  },
  detailRow: {
    ...flexRow,
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  detailText: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.regular,
  },
  trailingCluster: {
    alignItems: 'flex-end',
    gap: 4,
    flexShrink: 0,
  },
  metaValue: {
    ...textLtr,
    fontSize: typography.rowPrimary,
    fontFamily: fonts.numericBold,
    fontWeight: '700',
  },
  summaryFooter: {
    ...flexRow,
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 4,
    borderTopWidth: 1,
    gap: spacing.md,
  },
  summaryDividerBar: {
    width: 1,
    height: 28,
    alignSelf: 'center',
    flexShrink: 0,
  },
  summaryCell: {
    flex: 1,
    minWidth: 110,
    gap: 2,
  },
  summaryLabel: {
    ...textStart,
    fontSize: typography.tiny,
    fontFamily: fonts.medium,
  },
  summaryValue: {
    ...textLtr,
    ...textStart,
    fontSize: typography.rowPrimary,
    fontFamily: fonts.numericBold,
    fontWeight: '700',
  },
});
