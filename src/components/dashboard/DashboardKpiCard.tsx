import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { SurfaceProvider } from '@/providers/SurfaceContext';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { Text } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { phosphorIconMap } from '@/constants/iconMap';
import { createDashboardStyles } from './dashboardStyles';
import {
  primaryKpiDensity,
  primaryKpiSizing,
  useDashboardContentWidth,
  useDashboardKpiSlotWidth,
} from './dashboardLayout';

type IconName = Parameters<typeof AppIcon>[0]['name'];

type Props = {
  label: string;
  value: string;
  hint?: string;
  icon: string;
  tone?: string;
  wide?: boolean;
  tier?: 'primary' | 'secondary';
  index?: number;
};

export function DashboardKpiCard({ label, value, hint, icon, wide, tier = 'primary' }: Props) {
  const c = useColors();
  const ds = useMemo(() => createDashboardStyles(c), [c]);
  const contentWidth = useDashboardContentWidth();
  const slotWidth = useDashboardKpiSlotWidth(contentWidth, tier);
  const primarySlotWidth = useDashboardKpiSlotWidth(contentWidth, 'primary');
  const density = primaryKpiDensity(primarySlotWidth);
  const sizing = primaryKpiSizing(density);
  const dense = tier === 'primary' && !wide && density !== 'full';

  return (
    <View
      style={[
        tier === 'secondary' ? ds.kpiCellSecondary : ds.kpiCellPrimary,
        !wide && { width: slotWidth, maxWidth: slotWidth, flexBasis: slotWidth, flexGrow: 0 },
        wide ? ds.kpiCellWide : undefined,
      ]}
      accessibilityLabel={`${label}، ${value}${hint ? `، ${hint}` : ''}`}
    >
      <SurfaceProvider tier="light">
        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.borderSubtle }]}>
          <View style={styles.heading}>
            <Text style={[styles.label, { color: c.textMuted }, dense && { fontSize: sizing.label }]} numberOfLines={2}>
              {label}
            </Text>
            <View
              style={[
                styles.icon,
                { backgroundColor: c.softPrimary, borderRadius: radius.md },
                dense && { width: sizing.iconBox, height: sizing.iconBox },
              ]}
            >
              <AppIcon
                name={(phosphorIconMap[icon as keyof typeof phosphorIconMap] ?? icon) as IconName}
                size={dense ? sizing.icon : 18}
                weight="duotone"
                color={c.accent}
              />
            </View>
          </View>
          <Text
            style={[styles.value, { color: c.text }, dense && { fontSize: sizing.value }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.68}
          >
            {value}
          </Text>
          {hint ? <Text style={[styles.hint, { color: c.textCaption }]} numberOfLines={1}>{hint}</Text> : null}
        </View>
      </SurfaceProvider>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 104,
    justifyContent: 'space-between',
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderStartWidth: StyleSheet.hairlineWidth,
  },
  heading: { ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  label: { ...textStart, flex: 1, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.caption, lineHeight: 18 },
  icon: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  value: { ...textLtr, fontFamily: fonts.extraBold, fontWeight: '800', fontSize: typography.financialValue, lineHeight: 28, fontVariant: ['tabular-nums'] },
  hint: { ...textStart, fontFamily: fonts.regular, fontSize: typography.micro },
});
