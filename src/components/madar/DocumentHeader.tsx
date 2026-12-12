import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { AppBadge } from '@/components/ui/AppBadge';
import { FinancialValue } from './FinancialValue';
import { elevation } from '@/constants/elevation';
import { useColors } from '@/hooks/useColors';
import { SurfaceProvider } from '@/providers/SurfaceContext';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { textStyle } from '@/constants/textStyles';
import type { ComponentProps } from 'react';

type BadgeTone = NonNullable<ComponentProps<typeof AppBadge>['tone']>;

type Props = {
  title: string;
  subtitle?: string;
  statusLabel?: string;
  statusTone?: BadgeTone;
  amount?: string | number;
  currency?: string;
  meta?: string;
};

/** Transaction document identity header */
export function DocumentHeader({
  title,
  subtitle,
  statusLabel,
  statusTone,
  amount,
  currency,
  meta,
}: Props) {
  const c = useColors();
  return (
    <SurfaceProvider tier="light">
      <View
        style={[
          styles.root,
          {
            backgroundColor: c.surface,
            borderColor: c.borderSubtle,
          },
          elevation(c, 'sm'),
        ]}
      >
        <View style={styles.top}>
          <View style={styles.identity}>
            <AppText style={[textStyle('entityTitle'), { color: c.text }]} numberOfLines={2}>
              {title}
            </AppText>
            {subtitle ? (
              <AppText style={[textStyle('rowSecondary'), { color: c.textMuted }]} numberOfLines={1}>
                {subtitle}
              </AppText>
            ) : null}
            {meta ? (
              <AppText style={[textStyle('metadata'), { color: c.textCaption }]} numberOfLines={1}>
                {meta}
              </AppText>
            ) : null}
          </View>
          {statusLabel ? <AppBadge label={statusLabel} tone={statusTone} dot /> : null}
        </View>
        {amount != null ? (
          <View style={[styles.amountRow, { borderTopColor: c.borderSubtle }]}>
            <FinancialValue amount={amount} currency={currency} level="large" align="start" />
          </View>
        ) : null}
      </View>
    </SurfaceProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing.md,
    borderRadius: radius.feature,
    borderWidth: 1,
    padding: spacing.xl,
  },
  top: { ...flexRow, alignItems: 'flex-start', gap: spacing.md },
  identity: { flex: 1, gap: 4 },
  amountRow: {
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
