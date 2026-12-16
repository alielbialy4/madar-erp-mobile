import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppScreen } from '@/components/layout';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { AppButton } from '@/components/ui';
import {
  SettingsSection,
  SettingsStatusBanner,
  SettingsValueRow,
} from '@/components/settings/SettingsPrimitives';
import { posRegistersAPI } from '@/api/posRegisters';
import { normalizeApiError } from '@/utils/errors';
import { dateText } from '@/utils/format';
import { usePermissions } from '@/hooks/usePermissions';
import { useBranchSettingsLocale } from '@/utils/branchSettingsCopy';
import { spacing } from '@/constants/spacing';

type Props = {
  route: { params: { branchId: string; branchName?: string } };
  navigation: { goBack: () => void };
};

function modeLabel(mode: string, isEn = false): string {
  if (mode === 'multi_register') return isEn ? 'Independent POS Registers (per cashier)' : 'نقاط بيع مستقلة (درج لكل كاشير)';
  return isEn ? 'Shared Branch Cash Drawer' : 'درج نقدي مشترك للفرع';
}

export function BranchMultiRegisterCutoverScreen({ route, navigation }: Props) {
  const { branchName, branchId } = route.params;
  const toast = useToast();
  const { t, isEn } = useBranchSettingsLocale();
  const { can, hasFeature } = usePermissions();
  const allowed =
    hasFeature('multi_register') &&
    (can('configure_pos_registers') || can('access_admin_routes') || can('manage_branches'));

  const [assessment, setAssessment] = useState<Record<string, unknown> | null>(null);
  const [history, setHistory] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ready, transitions] = await Promise.all([
        posRegistersAPI.getMultiRegisterReadiness(
          { offline_pos_enabled: true, offline_schema_version: 3 },
          branchId,
        ),
        posRegistersAPI.getMultiRegisterTransitions(branchId),
      ]);
      setAssessment(ready ?? null);
      setHistory(Array.isArray(transitions) ? transitions : []);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    void load();
  }, [load]);

  const loaded = assessment != null;
  const mode = loaded ? String(assessment.current_mode ?? 'legacy_shared_drawer') : null;
  const target = mode === 'multi_register' ? 'legacy_shared_drawer' : 'multi_register';
  const ready = Boolean(assessment?.ready);

  const runTransition = async () => {
    if (!loaded) return;
    setLoading(true);
    try {
      await posRegistersAPI.transitionMultiRegisterMode(
        {
          to_mode: target,
          confirm: true,
          offline_pos_enabled: true,
          offline_schema_version: 3,
          reasons: [{ source: 'mobile_cutover', branch_id: branchId }],
        },
        branchId,
      );
      toast.success(
        target === 'multi_register'
          ? t('تم التبديل إلى وضع نقاط البيع المستقلة', 'Switched to independent POS registers mode')
          : t('تم الرجوع إلى وضع الدرج النقدي المشترك', 'Switched back to shared cash drawer mode'),
      );
      await load();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setLoading(false);
      setConfirm(false);
    }
  };

  return (
    <AppScreen
      title={t('التحويل بين أوضاع نقاط البيع', 'Switch POS Register Mode')}
      subtitle={branchName ?? ''}
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
    >
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl }}>
        {!allowed ? (
          <SettingsStatusBanner
            title={t('لا تملك الصلاحية', 'Permission required')}
            message={t(
              'يتطلب هذا الإجراء صلاحية إدارة الفروع أو نقاط البيع وتفعيل ميزة تعدد نقاط البيع في الباقة.',
              'This action requires branch/register management permissions and the multi-register plan feature.',
            )}
            tone="danger"
          />
        ) : null}

        <SettingsStatusBanner
          title={t('عملية إدارية متقدمة', 'Advanced Administrative Action')}
          message={t(
            'تتحكم هذه الشاشة في التحويل بين وضع نقاط البيع المستقلة ووضع الدرج المشترك عند استيفاء شروط الجاهزية.',
            'This screen switches between independent POS registers and shared drawer mode once readiness checks pass.',
          )}
          tone="warning"
        />

        {error ? <SettingsStatusBanner title={t('تعذر تحميل الحالة', 'Failed to load status')} message={error} tone="danger" /> : null}

        <SettingsSection title={t('حالة الوضع الحالي للفرع', 'Current Branch Mode')} icon="settings-applications">
          <SettingsValueRow
            label={t('الوضع الحالي', 'Current Mode')}
            value={mode ? modeLabel(mode, isEn) : '—'}
            tone="accent"
          />
          <SettingsValueRow
            label={t('الوضع البديل المتاح', 'Available Target Mode')}
            value={mode ? modeLabel(target, isEn) : '—'}
          />
          <SettingsValueRow
            label={t('حالة الجاهزية للتحويل', 'Switch Readiness')}
            value={ready ? t('جاهز للتحويل ✓', 'Ready to switch ✓') : t('غير جاهز — توجد ورديات أو قيود مفتوحة', 'Not ready — open shifts or blockers exist')}
            tone={ready ? 'success' : 'warning'}
            showDivider={false}
          />
        </SettingsSection>

        <View>
          <AppButton
            title={
              target === 'multi_register'
                ? t('التحويل إلى نقاط البيع المستقلة', 'Switch to Independent Registers')
                : t('الرجوع إلى وضع الدرج المشترك', 'Switch to Shared Drawer Mode')
            }
            variant="primary"
            loading={loading}
            disabled={!loaded || !allowed || loading || !ready}
            onPress={() => setConfirm(true)}
          />
        </View>

        <SettingsSection
          title={t('سجل التحولات السابقة', 'Mode Switch History')}
          icon="history"
          badge={`${history.length}`}
        >
          {history.length === 0 ? (
            <SettingsValueRow label={t('لا توجد تحولات مسجلة', 'No transitions recorded')} value="—" showDivider={false} />
          ) : (
            history.slice(0, 10).map((row, idx) => (
              <SettingsValueRow
                key={String(row.id ?? idx)}
                label={`${modeLabel(String(row.from_mode ?? ''), isEn)} ← ${modeLabel(String(row.to_mode ?? ''), isEn)}`}
                value={dateText(String(row.created_at ?? '')) || t('مكتمل', 'Completed')}
                showDivider={idx < Math.min(history.length, 10) - 1}
              />
            ))
          )}
        </SettingsSection>
      </ScrollView>

      <ConfirmDialog
        visible={confirm}
        title={t('تأكيد تبديل وضع نقاط البيع', 'Confirm POS Mode Switch')}
        message={t(
          `هل تريد التحويل من «${mode ? modeLabel(mode, isEn) : ''}» إلى «${modeLabel(target, isEn)}»؟`,
          `Switch from "${mode ? modeLabel(mode, isEn) : ''}" to "${modeLabel(target, isEn)}"?`,
        )}
        confirmLabel={t('تأكيد التحويل', 'Confirm Switch')}
        onConfirm={() => void runTransition()}
        onCancel={() => setConfirm(false)}
      />
    </AppScreen>
  );
}
