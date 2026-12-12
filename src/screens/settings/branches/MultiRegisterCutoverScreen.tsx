import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import {
  posRegistersAPI,
  type MultiRegisterReadinessAssessment,
  type MultiRegisterTransitionRecord,
} from '@/api/posRegisters';
import { ListScreenLayout } from '@/components/layout';
import { AppButton, AppIcon } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { EntityRow, MadarSection, MadarSurface } from '@/components/madar';
import { AppBanner, AppEmptyState, AppErrorState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { useColors } from '@/hooks/useColors';
import { usePermissions } from '@/hooks/usePermissions';
import { useTu } from '@/i18n/useTu';
import { normalizeApiError } from '@/utils/errors';
import { dateText } from '@/utils/format';
import { spacing } from '@/constants/spacing';
import { textStart } from '@/constants/layout';

function checkTone(status: unknown): 'success' | 'warning' | 'danger' {
  const s = typeof status === 'string' ? status : String(status ?? '');
  if (s === 'PASS') return 'success';
  if (s === 'WARNING') return 'warning';
  return 'danger';
}

const MODE_LABELS_AR: Record<string, string> = {
  multi_register: 'تعدد أجهزة الكاشير والأدراج',
  legacy_shared_drawer: 'درج مشترك للفرع',
};

const CHECK_LABELS_AR: Record<string, string> = {
  feature_enabled: 'تفعيل ميزة تعدد أجهزة الكاشير',
  no_open_shift: 'لا توجد وردية مفتوحة حالياً',
  no_open_sessions: 'لا توجد جلسات أدراج مفتوحة',
  active_registers: 'توفر أجهزة كاشير نشطة',
  offline_queue_clear: 'خلو طابور المزامنة غير المتصلة',
  offline_schema_ready: 'جاهزية مخطط العمل دون اتصال',
  offline_schema: 'توافق مخطط التخزين دون اتصال',
  legacy_vault_clean: 'سلامة ربط الخزينة السابقة',
  unique_drawers: 'استقلالية الأدراج النقدية لكل جهاز',
  migrations_current: 'تحديث مخطط قاعدة البيانات',
  session_owned_offline_failed: 'عدم وجود عمليات مزامنة فاشلة على الجلسات',
  session_owned_offline_pending: 'عدم وجود عمليات مزامنة معلّقة على الجلسات',
  permissions_ready: 'جاهزية صلاحيات تعدد الأدراج',
  frontend_version: 'توافق إصدار واجهة الويب',
  mobile_version: 'توافق إصدار تطبيق الجوال',
  no_pending_offline_cash: 'عدم وجود حركات نقدية غير متزامنة',
  no_unresolved_reconciliation: 'عدم وجود فروقات تسوية غير محسومة',
  attribution_audit_clean: 'سلامة إسناد العمليات للأجهزة',
  register_configuration: 'اكتمال إعداد أجهزة الكاشير',
  existing_register_topology_mismatch: 'تطابق هيكل الأجهزة الحالي مع الخطة',
  upgrade_offline_rows_pending_or_failed: 'تسوية سجلات العمل دون اتصال قبل التحويل',
  legacy_vault_financial_account_ready: 'جاهزية الحساب المالي للخزينة السابقة',
  legacy_vault_financial_account_missing: 'الحساب المالي للخزينة السابقة غير موجود',
  legacy_vault_financial_account_invalid: 'الحساب المالي للخزينة السابقة غير صالح',
  legacy_vault_financial_account_ledger_mismatch: 'عدم تطابق دفتر الأستاذ للخزينة السابقة',
  legacy_vault_empty_link_repair: 'إصلاح ربط الخزينة السابقة الفارغة',
  legacy_vault_compatibility_required: 'تجهيز توافق الخزينة السابقة مع النظام الجديد',
  legacy_vault_balance_review_required: 'مراجعة رصيد الخزينة السابقة قبل التحويل',
  legacy_vault_link_conflict: 'تعارض في ربط الحساب المالي للخزينة السابقة',
};

function readinessCheckLabel(code: unknown): string {
  if (code && typeof code === 'object') {
    const rec = code as Record<string, unknown>;
    const inner = rec.code ?? rec.key ?? rec.message;
    if (inner) return readinessCheckLabel(inner);
  }
  const codeStr = typeof code === 'string' ? code : String(code ?? '');
  if (!codeStr) return 'فحص جاهزية';
  if (CHECK_LABELS_AR[codeStr]) return CHECK_LABELS_AR[codeStr];
  if (codeStr.startsWith('register_drawer_')) {
    return `ربط الدرج النقدي للجهاز (\u2066${codeStr.replace('register_drawer_', '')}\u2069)`;
  }
  return codeStr.replace(/_/g, ' ');
}

function readinessStatusLabel(status: unknown): string {
  const s = typeof status === 'string' ? status : String(status ?? '');
  if (s === 'PASS') return 'جاهز';
  if (s === 'WARNING') return 'تنبيه';
  if (s === 'FAIL' || s === 'BLOCKER') return 'عائق';
  return s || '—';
}

function translateNextStep(step: unknown): string {
  const stepStr = typeof step === 'string' ? step : String(step ?? '');
  const m = stepStr.match(/^Resolve blocker:\s*([a-z0-9_]+)(?:\s*[—-]\s*(.*))?$/i);
  if (m) {
    const label = readinessCheckLabel(m[1]);
    const detail = m[2]?.trim();
    return detail ? `معالجة العائق (${label}): ${detail}` : `معالجة العائق قبل التحويل: ${label}`;
  }
  return stepStr;
}

export function MultiRegisterCutoverScreen({
  route,
  navigation,
}: {
  route: { params: { id: string; name?: string } };
  navigation: any;
}) {
  const c = useColors();
  const tx = useTu();
  const toast = useToast();
  const { can } = usePermissions();
  const branchId = String(route.params.id);
  const canConfigure = can(['configure_pos_registers', 'access_admin_routes']);

  const [assessment, setAssessment] = useState<MultiRegisterReadinessAssessment | null>(null);
  const [history, setHistory] = useState<MultiRegisterTransitionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ready, transitions] = await Promise.all([
        posRegistersAPI.getReadiness({ offline_pos_enabled: true, offline_schema_version: 3 }, branchId),
        posRegistersAPI.getTransitions(branchId).catch(() => []),
      ]);
      setAssessment(ready);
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

  const mode = assessment?.current_mode ?? 'legacy_shared_drawer';
  const target: 'legacy_shared_drawer' | 'multi_register' =
    mode === 'multi_register' ? 'legacy_shared_drawer' : 'multi_register';
  const canCutover = mode === 'multi_register' || Boolean(assessment?.ready);
  const actionLabel = mode === 'multi_register' ? tx('الرجوع للدرج المشترك') : tx('تفعيل تعدد أجهزة الكاشير');

  const executeTransition = async () => {
    setBusy(true);
    try {
      const res = await posRegistersAPI.transitionMode(
        {
          to_mode: target,
          confirm: true,
          offline_pos_enabled: true,
          offline_schema_version: 3,
          reasons: [{ source: 'cutover_wizard', branch_id: branchId }],
        },
        branchId,
      );
      if (res?.status === 'error') {
        toast.error(res.message || tx('تعذر تنفيذ التحويل'));
        if (res.data?.readiness) setAssessment(res.data.readiness);
        return;
      }
      setConfirmOpen(false);
      toast.success(mode === 'multi_register' ? tx('تم الرجوع للدرج المشترك') : tx('تم تفعيل تعدد الأجهزة'));
      await load();
    } catch (err: any) {
      const readiness = err?.response?.data?.data?.readiness;
      if (readiness) setAssessment(readiness);
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ListScreenLayout
      title={tx('التحول لتعدد أجهزة الكاشير')}
      subtitle={route.params.name ? `\u2068${route.params.name}\u2069` : branchId}
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
      hero={{
        eyebrow: tx('أجهزة الكاشير'),
        title: route.params.name ? `\u2068${route.params.name}\u2069` : tx('تبديل وضع الأجهزة'),
        subtitle: `${tx('الوضع الحالي')}: ${MODE_LABELS_AR[mode] ?? mode}`,
        compact: true,
        actions: canConfigure ? (
          <AppButton
            title={actionLabel}
            size="sm"
            variant={mode === 'multi_register' ? 'secondary' : 'primary'}
            disabled={loading || busy || (target === 'multi_register' && !canCutover)}
            onPress={() => setConfirmOpen(true)}
          />
        ) : undefined,
      }}
    >
      {loading && !assessment ? <AppLoadingState /> : null}
      {error && !assessment ? <AppErrorState message={error} onRetry={() => void load()} /> : null}

      {assessment ? (
        <ScrollView contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xxl }} showsVerticalScrollIndicator={false}>
          {(assessment.blockers ?? []).length > 0 ? (
            <MadarSection title={tx('عوائق التحول الحالية')}>
              <View style={{ gap: spacing.xs + 2 }}>
                {(assessment.blockers ?? []).map((b, idx) => (
                  <AppBanner
                    key={idx}
                    tone="danger"
                    message={readinessCheckLabel(b)}
                  />
                ))}
              </View>
            </MadarSection>
          ) : null}

          <MadarSection title={tx('فحوصات الجاهزية')}>
            <MadarSurface padded={false}>
              {(assessment.checks ?? []).map((chk, idx) => {
                const tone = checkTone(chk.status);
                const iconName =
                  tone === 'success' ? 'check-circle' : tone === 'warning' ? 'warning-amber' : 'error-outline';
                const iconColor =
                  tone === 'success' ? c.success : tone === 'warning' ? c.warning : c.danger;
                return (
                  <EntityRow
                    key={`${String(chk.code ?? 'chk')}-${idx}`}
                    fallback={<AppIcon name={iconName} size={18} color={iconColor} weight="duotone" />}
                    primary={readinessCheckLabel(chk.code)}
                    secondary={chk.message ?? undefined}
                    badgeLabel={readinessStatusLabel(chk.status)}
                    badgeTone={tone}
                    showDivider={idx < (assessment.checks?.length ?? 0) - 1}
                  />
                );
              })}
            </MadarSurface>
          </MadarSection>

          {(assessment.next_steps ?? []).length > 0 ? (
            <MadarSection title={tx('الخطوات المطلوبة')}>
              <MadarSurface style={{ gap: spacing.xs + 2 }}>
                {(assessment.next_steps ?? []).map((step, idx) => (
                  <Text key={idx} style={{ ...textStart, color: c.warning, lineHeight: 21 }}>
                    • {translateNextStep(step)}
                  </Text>
                ))}
              </MadarSurface>
            </MadarSection>
          ) : null}

          <MadarSection title={tx('سجل التحولات')}>
            {history.length === 0 ? (
              <MadarSurface>
                <AppEmptyState title={tx('لا يوجد سجل تحولات سابق')} />
              </MadarSurface>
            ) : (
              <MadarSurface padded={false}>
                {history.map((item, idx) => (
                  <EntityRow
                    key={item.id}
                    fallback={<AppIcon name="history" size={18} color={c.accent} weight="duotone" />}
                    primary={`${MODE_LABELS_AR[item.from_mode ?? ''] ?? item.from_mode ?? '—'} ← ${MODE_LABELS_AR[item.to_mode ?? ''] ?? item.to_mode ?? '—'}`}
                    secondary={item.actor?.name ? `بواسطة: \u2068${item.actor.name}\u2069` : undefined}
                    meta={item.created_at ? dateText(item.created_at) : undefined}
                    showDivider={idx < history.length - 1}
                  />
                ))}
              </MadarSurface>
            )}
          </MadarSection>
        </ScrollView>
      ) : null}

      <ConfirmDialog
        visible={confirmOpen}
        title={actionLabel}
        message={tx('هل أنت متأكد من تغيير وضع أجهزة الكاشير لهذا الفرع؟')}
        confirmLabel={tx('تأكيد')}
        loading={busy}
        onConfirm={() => void executeTransition()}
        onCancel={() => setConfirmOpen(false)}
      />
    </ListScreenLayout>
  );
}
