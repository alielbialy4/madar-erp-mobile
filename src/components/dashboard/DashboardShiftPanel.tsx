import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppBadge, AppButton, AppIcon } from '@/components/ui';
import { Text } from '@/components/ui/AppText';
import { FinancialValue } from '@/components/madar';
import { useColors } from '@/hooks/useColors';
import { SurfaceProvider } from '@/providers/SurfaceContext';
import { dateText } from '@/utils/format';
import { parseApiMoneyFirst } from '@/utils/parseMoney';
import { elevation } from '@/constants/elevation';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { DashboardSection } from './DashboardSection';

type Shift = Record<string, unknown> | null | undefined;

type Props = {
  shift: Shift;
  onOpenShift?: () => void;
  onManageShifts?: () => void;
};

export function DashboardShiftPanel({ shift, onOpenShift, onManageShifts }: Props) {
  const { i18n } = useTranslation();
  const lang = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').slice(0, 2);
  const L = (ar: string, en: string, fr: string) => (lang === 'fr' ? fr : lang === 'en' ? en : ar);
  const c = useColors();
  const hasStartingCash = shift != null && shift.starting_cash != null;
  const startingCashNum = hasStartingCash ? (parseApiMoneyFirst(shift?.starting_cash as string | number) ?? 0) : 0;
  const shiftCode =
    shift?.shift_no != null
      ? `#${String(shift.shift_no)}`
      : shift?.id
        ? `#${String(shift.id).slice(0, 6).toUpperCase()}`
        : null;

  const metaParts = [
    shift?.cashier_name ? `${L('الكاشير', 'Cashier', 'Caissier')}: ${String(shift.cashier_name)}` : null,
    shift?.vault_name ? String(shift.vault_name) : null,
    shift?.branch_name ? String(shift.branch_name) : null,
  ].filter(Boolean);

  return (
    <DashboardSection
      title={L('الوردية الحالية', 'Current Shift', 'Service actuel')}
      hint={L(
        'حالة وردية الصندوق النشطة على هذا الفرع.',
        'Active register shift status for this branch.',
        'État du service de caisse actif sur cette succursale.',
      )}
      icon="schedule"
      iconTone={shift ? 'success' : 'warning'}
      badge={shift ? L('نشطة', 'Active', 'Actif') : L('مغلقة', 'Closed', 'Fermé')}
      badgeTone={shift ? 'success' : 'warning'}
    >
      {shift ? (
        <View
          style={[
            styles.card,
            { backgroundColor: c.surface, borderColor: c.borderSubtle },
            elevation(c, 'sm'),
          ]}
        >
          <View style={styles.leadRow}>
            <View
              style={[
                styles.iconWell,
                { backgroundColor: c.softSuccess, borderColor: c.softSuccessBorder },
              ]}
            >
              <AppIcon name="point-of-sale" size={20} color={c.success} weight="duotone" />
            </View>
            <View style={styles.copyCol}>
              <View style={styles.titleLine}>
                <Text style={[styles.shiftTitle, { color: c.text }]}>
                  {L('الوردية المفتوحة', 'Active Shift', 'Service ouvert')}
                  {shiftCode ? ` ${shiftCode}` : ''}
                </Text>
                <AppBadge label={L('مفتوحة الآن', 'Live', 'En cours')} tone="success" />
              </View>
              {metaParts.length > 0 ? (
                <Text style={[styles.metaText, { color: c.textSecondary }]} numberOfLines={2}>
                  {metaParts.join(' · ')}
                </Text>
              ) : null}
              <Text style={[styles.timeText, { color: c.textMuted }]}>
                {shift.opened_at
                  ? `${L('افتتحت', 'Opened', 'Ouvert')}: ${dateText(String(shift.opened_at))}`
                  : L('وقت الفتح غير متاح', 'Open time unavailable', 'Heure d’ouverture indisponible')}
              </Text>
            </View>
          </View>

          <View style={styles.trailingCluster}>
            {hasStartingCash ? (
              <View style={[styles.cashPill, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
                <Text style={[styles.cashLabel, { color: c.textMuted }]}>
                  {L('رصيد البداية', 'Opening Cash', 'Fond initial')}
                </Text>
                <FinancialValue amount={startingCashNum} currency="ج.م" level="value" align="end" />
              </View>
            ) : null}
            {onManageShifts ? (
              <AppButton
                title={L('إدارة الورديات', 'Manage shifts', 'Gérer les services')}
                variant="secondary"
                size="sm"
                leftIcon="schedule"
                onPress={onManageShifts}
              />
            ) : null}
          </View>
        </View>
      ) : (
        <View
          style={[
            styles.card,
            { backgroundColor: c.surface, borderColor: c.borderSubtle },
            elevation(c, 'sm'),
          ]}
        >
          <View style={styles.leadRow}>
            <View
              style={[
                styles.iconWell,
                { backgroundColor: c.softWarning, borderColor: c.softWarningBorder },
              ]}
            >
              <AppIcon name="schedule" size={20} color={c.warning} weight="duotone" />
            </View>
            <View style={styles.copyCol}>
              <Text style={[styles.shiftTitle, { color: c.text }]}>
                {L('لا توجد وردية مفتوحة على هذا الفرع', 'No open shift on this branch', 'Aucun service ouvert sur cette succursale')}
              </Text>
              <Text style={[styles.timeText, { color: c.textMuted }]}>
                {L(
                  'افتح وردية صندوق جديدة لبدء عمليات البيع وتسجيل النقدية.',
                  'Open a new register shift to begin checkout and drawer tracking.',
                  'Ouvrez un nouveau service de caisse pour commencer les ventes.',
                )}
              </Text>
            </View>
          </View>
          {onOpenShift ? (
            <AppButton
              title={L('فتح وردية', 'Open shift', 'Ouvrir un service')}
              variant="primary"
              size="sm"
              leftIcon="schedule"
              onPress={onOpenShift}
            />
          ) : null}
        </View>
      )}
    </DashboardSection>
  );
}

const styles = StyleSheet.create({
  card: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.xxl,
    borderWidth: 1,
  },
  leadRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
    minWidth: 220,
  },
  iconWell: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  copyCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  titleLine: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  shiftTitle: {
    ...textStart,
    fontSize: typography.cardTitle,
    fontFamily: fonts.extraBold,
  },
  metaText: {
    ...textStart,
    fontSize: typography.small,
    fontFamily: fonts.medium,
  },
  timeText: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.regular,
  },
  trailingCluster: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  cashPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: 2,
  },
  cashLabel: {
    ...textStart,
    fontSize: typography.micro,
    fontFamily: fonts.bold,
  },
});
