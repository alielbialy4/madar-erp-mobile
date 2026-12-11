import React, { useMemo } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppButton } from '@/components/ui';
import { Text } from '@/components/ui/AppText';
import { MadarSection, MetricBlock } from '@/components/madar';
import { useColors } from '@/hooks/useColors';
import { money } from '@/utils/format';
import { spacing } from '@/constants/spacing';
import { createDashboardStyles } from './dashboardStyles';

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
  const ds = useMemo(() => createDashboardStyles(c), [c]);

  return (
    <MadarSection
      title={L('الوردية الحالية', 'Current Shift', 'Service actuel')}
      action={
        <Text style={[ds.sectionHint, { color: shift ? c.success : c.warning }]}>
          {shift ? L('نشطة', 'Active', 'Actif') : L('مغلقة', 'Closed', 'Fermé')}
        </Text>
      }
    >
      {shift ? (
        <View style={{ gap: spacing.md }}>
          <MetricBlock
            label={L('رصيد البداية', 'Opening Cash', 'Fond de caisse initial')}
            value={money(shift.starting_cash ?? 0)}
            hint={[
              shift.cashier_name ? `${L('كاشير', 'Cashier', 'Caissier')} ${String(shift.cashier_name)}` : null,
              shift.vault_name ? String(shift.vault_name) : null,
            ]
              .filter(Boolean)
              .join(' · ') || undefined}
            level="B"
            tone="info"
          />
          <Text style={ds.sectionHint}>
            {shift.opened_at
              ? `${L('افتتحت', 'Opened', 'Ouvert')} ${String(shift.opened_at)}`
              : L('وقت الفتح غير متاح', 'Open time unavailable', 'Heure d’ouverture indisponible')}
          </Text>
          {onManageShifts ? (
            <AppButton title={L('إدارة الورديات', 'Manage shifts', 'Gérer les services')} variant="outline" size="sm" onPress={onManageShifts} />
          ) : null}
        </View>
      ) : (
        <View style={[ds.emptyBox, { gap: spacing.md }]}>
          <Text style={ds.emptyText}>{L('لا توجد وردية مفتوحة على هذا الفرع', 'No open shift on this branch', 'Aucun service ouvert sur cette succursale')}</Text>
          {onOpenShift ? <AppButton title={L('فتح وردية', 'Open shift', 'Ouvrir un service')} size="sm" onPress={onOpenShift} /> : null}
        </View>
      )}
    </MadarSection>
  );
}
