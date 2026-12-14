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
import { spacing } from '@/constants/spacing';

type Props = {
  route: { params: { branchId: string; branchName?: string } };
  navigation: { goBack: () => void };
};

function modeLabel(mode: string): string {
  return mode === 'multi_register' ? 'نقاط بيع مستقلة (درج لكل كاشير)' : 'درج نقدي مشترك للفرع';
}

export function BranchMultiRegisterCutoverScreen({ route, navigation }: Props) {
  const { branchName, branchId } = route.params;
  const toast = useToast();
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
        posRegistersAPI.getMultiRegisterReadiness({ offline_pos_enabled: true, offline_schema_version: 3 }),
        posRegistersAPI.getMultiRegisterTransitions(),
      ]);
      setAssessment(ready ?? null);
      setHistory(Array.isArray(transitions) ? transitions : []);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const mode = String(assessment?.current_mode ?? 'legacy_shared_drawer');
  const target = mode === 'multi_register' ? 'legacy_shared_drawer' : 'multi_register';
  const ready = Boolean(assessment?.ready);

  const runTransition = async () => {
    setLoading(true);
    try {
      await posRegistersAPI.transitionMultiRegisterMode({
        to_mode: target,
        confirm: true,
        offline_pos_enabled: true,
        offline_schema_version: 3,
        reasons: [{ source: 'mobile_cutover', branch_id: branchId }],
      });
      toast.success(
        target === 'multi_register'
          ? 'تم التبديل إلى وضع نقاط البيع المستقلة'
          : 'تم الرجوع إلى وضع الدرج النقدي المشترك',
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
      title="إعدادات وضع نقاط البيع"
      subtitle={branchName ?? ''}
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
    >
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl }}>
        {!allowed ? (
          <SettingsStatusBanner
            title="لا تملك الصلاحية"
            message="يتطلب هذا الإجراء صلاحية إدارة الفروع أو نقاط البيع وتفعيل ميزة تعدد نقاط البيع في الباقة."
            tone="danger"
          />
        ) : null}

        <SettingsStatusBanner
          title="عملية إدارية متقدمة"
          message="تتحكم هذه الشاشة في التحويل بين وضع نقاط البيع المستقلة ووضع الدرج المشترك عند استيفاء شروط الجاهزية."
          tone="warning"
        />

        {error ? <SettingsStatusBanner title="تعذر تحميل الحالة" message={error} tone="danger" /> : null}

        <SettingsSection title="حالة الوضع الحالي للفرع" icon="settings-applications">
          <SettingsValueRow label="الوضع الحالي" value={modeLabel(mode)} tone="accent" />
          <SettingsValueRow label="الوضع البديل المتاح" value={modeLabel(target)} />
          <SettingsValueRow
            label="حالة الجاهزية للتحويل"
            value={ready ? 'جاهز للتحويل ✓' : 'غير جاهز — توجد ورديات أو قيود مفتوحة'}
            tone={ready ? 'success' : 'warning'}
            showDivider={false}
          />
        </SettingsSection>

        <View>
          <AppButton
            title={
              target === 'multi_register'
                ? 'التحويل إلى نقاط البيع المستقلة'
                : 'الرجوع إلى وضع الدرج المشترك'
            }
            variant="primary"
            loading={loading}
            disabled={!allowed || loading || !ready}
            onPress={() => setConfirm(true)}
          />
        </View>

        <SettingsSection
          title="سجل التحولات السابقة"
          icon="history"
          badge={`${history.length}`}
        >
          {history.length === 0 ? (
            <SettingsValueRow label="لا توجد تحولات مسجلة" value="—" showDivider={false} />
          ) : (
            history.slice(0, 10).map((row, idx) => (
              <SettingsValueRow
                key={String(row.id ?? idx)}
                label={`${modeLabel(String(row.from_mode ?? ''))} ← ${modeLabel(String(row.to_mode ?? ''))}`}
                value={dateText(String(row.created_at ?? '')) || 'مكتمل'}
                showDivider={idx < Math.min(history.length, 10) - 1}
              />
            ))
          )}
        </SettingsSection>
      </ScrollView>

      <ConfirmDialog
        visible={confirm}
        title="تأكيد تبديل وضع نقاط البيع"
        message={`هل تريد التحويل من «${modeLabel(mode)}» إلى «${modeLabel(target)}»؟`}
        confirmLabel="تأكيد التحويل"
        onConfirm={() => void runTransition()}
        onCancel={() => setConfirm(false)}
      />
    </AppScreen>
  );
}
