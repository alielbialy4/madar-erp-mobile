import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { ListScreenLayout } from '@/components/layout';
import { AppBanner, ConfirmDialog, useToast } from '@/components/feedback';
import { AppButton, AppText as Text } from '@/components/ui';
import { MadarSurface } from '@/components/madar';
import { posRegistersAPI } from '@/api/posRegisters';
import { normalizeApiError } from '@/utils/errors';
import { usePermissions } from '@/hooks/usePermissions';
import { spacing } from '@/constants/spacing';
import { textStart } from '@/constants/layout';

type Props = {
  route: { params: { branchId: string; branchName?: string } };
  navigation: { goBack: () => void };
};

/** Mobile parity for web `/branches/:id/register-cutover`. */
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
      toast.success(target === 'multi_register' ? 'تم القطع إلى الأدراج المتعددة' : 'تم الرجوع للدرج المشترك');
      await load();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setLoading(false);
      setConfirm(false);
    }
  };

  return (
    <ListScreenLayout
      title="قطع تفعيل الأدراج"
      subtitle={branchName ? `فرع: ${branchName}` : `فرع ${branchId}`}
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
    >
      <View style={{ gap: spacing.md, paddingBottom: spacing.xxl }}>
        {!allowed ? (
          <AppBanner
            tone="danger"
            message="يتطلب ميزة multi_register وصلاحية configure_pos_registers أو manage_branches."
          />
        ) : null}
        <AppBanner
          tone="warning"
          message="عملية مدقّقة ومقيدة بفحوصات الجاهزية. لا تُنفَّذ على بيانات إنتاج حقيقية أثناء الاعتماد."
        />
        {error ? <AppBanner tone="danger" message={error} /> : null}
        <MadarSurface>
          <Text style={textStart}>الوضع الحالي: {mode}</Text>
          <Text style={textStart}>الهدف: {target}</Text>
          <Text style={textStart}>الجاهزية: {ready ? 'جاهز' : 'غير جاهز / يحتاج مراجعة'}</Text>
        </MadarSurface>
        <AppButton
          title={target === 'multi_register' ? 'قطع إلى multi_register' : 'رجوع إلى shared drawer'}
          variant="danger"
          disabled={!allowed || (!ready && target === 'multi_register')}
          onPress={() => setConfirm(true)}
        />
        <MadarSurface>
          <Text style={textStart}>سجل الانتقالات: {history.length}</Text>
          <Text style={{ ...textStart, fontSize: 12 }}>
            {JSON.stringify(assessment ?? {}, null, 2).slice(0, 3000)}
          </Text>
        </MadarSurface>
      </View>

      <ConfirmDialog
        visible={confirm}
        title="تأكيد القطع"
        message={`تأكيد الانتقال إلى ${target}؟`}
        confirmLabel="تنفيذ"
        onConfirm={() => void runTransition()}
        onCancel={() => setConfirm(false)}
      />
    </ListScreenLayout>
  );
}
