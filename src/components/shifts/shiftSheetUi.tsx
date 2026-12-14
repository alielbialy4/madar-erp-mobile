import React, { useMemo } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { FinancialValue } from '@/components/madar';
import { useColors } from '@/hooks/useColors';
import type { AppColors } from '@/constants/colors';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';

type KpiTone = 'default' | 'success' | 'warning' | 'danger' | 'info';

const KPI_TONE_ICON: Record<KpiTone, string> = {
  default: 'insights',
  success: 'trending-up',
  warning: 'warning-amber',
  danger: 'trending-down',
  info: 'payments',
};

const MONEY_REGEX = /^([+-]?[\d,]+(?:\.\d+)?)\s*(ج\.م|ر\.س|د\.إ|د\.ك|EGP|SAR|AED|USD|\$)$/i;

function parseMoneyText(raw: string): { amount: string; currency: string } | null {
  const match = raw.trim().match(MONEY_REGEX);
  if (!match) return null;
  return { amount: match[1].replace(/,/g, ''), currency: match[2] };
}

export function ShiftKpiRow({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: string;
  tone?: KpiTone;
}) {
  const c = useColors();
  const parsed = parseMoneyText(value);
  const color =
    tone === 'success' ? c.success : tone === 'warning' ? c.warning : tone === 'danger' ? c.danger : tone === 'info' ? c.info : c.text;
  const fvTone = tone === 'success' ? 'positive' : tone === 'danger' ? 'negative' : tone === 'info' ? 'accent' : 'default';
  return (
    <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center', paddingVertical: spacing.xs }}>
      <AppText style={{ ...textStart, color: c.textMuted, fontSize: typography.small, flex: 1 }}>{label}</AppText>
      {parsed ? (
        <FinancialValue amount={parsed.amount} currency={parsed.currency} level="inline" tone={fvTone} />
      ) : (
        <AppText numeric style={{ fontWeight: '800', color, fontFamily: fonts.bold }}>{value}</AppText>
      )}
    </View>
  );
}

export function ShiftKpiTile({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: string;
  tone?: KpiTone;
}) {
  const c = useColors();
  const styles = useMemo(() => createKpiStyles(c), [c]);
  const parsed = parseMoneyText(value);
  const toneFg =
    tone === 'success'
      ? c.success
      : tone === 'warning'
        ? c.warning
        : tone === 'danger'
          ? c.danger
          : tone === 'info'
            ? c.info
            : c.text;
  const fvTone = tone === 'success' ? 'positive' : tone === 'danger' ? 'negative' : tone === 'info' ? 'accent' : 'default';
  return (
    <View style={[styles.kpiTile, { backgroundColor: c.surface, borderColor: c.border }]}>
      <View style={[styles.kpiIcon, { backgroundColor: c.surfaceMuted }]}>
        <AppIcon name={KPI_TONE_ICON[tone]} size={18} color={toneFg} weight="duotone" />
      </View>
      <AppText style={[styles.kpiLabel, { color: c.textMuted }]} numberOfLines={1}>
        {label}
      </AppText>
      {parsed ? (
        <FinancialValue amount={parsed.amount} currency={parsed.currency} level="value" align="start" tone={fvTone} />
      ) : (
        <AppText numeric style={[styles.kpiValue, { color: toneFg }]} numberOfLines={1}>
          {value}
        </AppText>
      )}
    </View>
  );
}

export function ShiftInfoTile({ label, value }: { label: string; value: string }) {
  const c = useColors();
  const styles = useMemo(() => createInfoStyles(c), [c]);
  return (
    <View style={styles.infoTile}>
      <AppText style={styles.infoLabel} numberOfLines={1}>
        {label}
      </AppText>
      <AppText style={styles.infoValue} numberOfLines={2}>
        {value}
      </AppText>
    </View>
  );
}

export function ShiftHighlightCard({
  label,
  value,
  icon = 'account-balance-wallet',
}: {
  label: string;
  value: string;
  icon?: string;
}) {
  const c = useColors();
  const styles = useMemo(() => createHighlightStyles(c), [c]);
  const parsed = parseMoneyText(value);
  return (
    <View style={styles.highlight}>
      <View style={styles.highlightIcon}>
        <AppIcon name={icon} size={22} color={c.accent} weight="duotone" />
      </View>
      <View style={styles.highlightText}>
        <AppText style={styles.highlightLabel}>{label}</AppText>
        {parsed ? (
          <FinancialValue amount={parsed.amount} currency={parsed.currency} level="large" align="start" />
        ) : (
          <AppText numeric style={styles.highlightValue}>{value}</AppText>
        )}
      </View>
    </View>
  );
}

export function ShiftSectionCard({
  title,
  icon,
  children,
  style,
}: {
  title: string;
  icon?: string;
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const c = useColors();
  const styles = useMemo(() => createSectionStyles(c), [c]);
  return (
    <View style={[styles.section, style]}>
      <View style={styles.sectionHeader}>
        {icon ? (
          <View style={styles.sectionIcon}>
            <AppIcon name={icon} size={18} color={c.accent} weight="duotone" />
          </View>
        ) : null}
        <AppText style={styles.sectionTitle}>{title}</AppText>
      </View>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

export function ShiftSheetFooter({ children }: { children: React.ReactNode }) {
  const c = useColors();
  return (
    <View
      style={{
        ...flexRow,
        gap: spacing.sm,
        paddingTop: spacing.md,
        borderTopWidth: 1,
        borderTopColor: c.borderSubtle,
        marginTop: spacing.sm,
      }}
    >
      {children}
    </View>
  );
}

function createKpiStyles(c: AppColors) {
  return StyleSheet.create({
    kpiTile: {
      flexGrow: 1,
      flexBasis: '45%',
      minWidth: 160,
      borderRadius: radius.md,
      borderWidth: StyleSheet.hairlineWidth,
      padding: spacing.md,
      gap: spacing.xs,
    },
    kpiIcon: {
      width: 32,
      height: 32,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    kpiLabel: { ...textStart, fontSize: typography.tiny, fontFamily: fonts.medium, fontWeight: '600' },
    kpiValue: { ...textStart, fontSize: typography.body, fontFamily: fonts.bold, fontWeight: '800' },
  });
}

function createInfoStyles(c: AppColors) {
  return StyleSheet.create({
    infoTile: {
      flexGrow: 1,
      flexBasis: '45%',
      minWidth: 160,
      backgroundColor: c.surface,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.border,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.sm,
      gap: 2,
    },
    infoLabel: { ...textStart, fontSize: typography.tiny, color: c.textMuted, fontFamily: fonts.medium },
    infoValue: { ...textStart, fontSize: typography.small, fontFamily: fonts.bold, fontWeight: '700', color: c.text },
  });
}

function createHighlightStyles(c: AppColors) {
  return StyleSheet.create({
    highlight: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.md,
      borderRadius: radius.lg,
      backgroundColor: c.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    highlightIcon: {
      width: 36,
      height: 36,
      borderRadius: radius.md,
      backgroundColor: c.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    highlightText: { flex: 1, minWidth: 0, gap: 2 },
    highlightLabel: { ...textStart, color: c.textMuted, fontSize: typography.small, fontFamily: fonts.medium },
    highlightValue: { ...textStart, color: c.primary, fontSize: typography.pageTitle, fontFamily: fonts.bold, fontWeight: '800' },
  });
}

function createSectionStyles(c: AppColors) {
  return StyleSheet.create({
    section: {
      backgroundColor: c.surface,
      borderRadius: radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      overflow: 'hidden',
    },
    sectionHeader: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      backgroundColor: c.surface,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.border,
    },
    sectionIcon: {
      width: 30,
      height: 30,
      borderRadius: radius.md,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sectionTitle: {
      ...textStart,
      flex: 1,
      fontSize: typography.body,
      fontFamily: fonts.bold,
      fontWeight: '700',
      color: c.text,
    },
    sectionBody: { padding: spacing.md, gap: spacing.sm },
  });
}
