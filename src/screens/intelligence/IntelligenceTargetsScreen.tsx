import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBanner } from '@/components/feedback';
import { AppBadge, AppButton, AppInput, AppSelect, AppText as Text } from '@/components/ui';
import { DenseRow, MadarSection, MadarSurface } from '@/components/madar';
import { ResourceList } from '@/components/lists';
import {
  intelligenceTargetsAPI,
  type SalesTarget,
  type TargetPerformance,
  type TargetPeriodType,
  type TargetScopeType,
} from '@/api/intelligenceTargets';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { usePermissions } from '@/hooks/usePermissions';
import { normalizeApiError } from '@/utils/errors';
import { asText, money } from '@/utils/format';
import { spacing } from '@/constants/spacing';

export function IntelligenceTargetsScreen({ navigation }: { navigation: any }) {
  const { can } = usePermissions();
  const user = useAuthStore((s) => s.user);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const allowed = can('view_reports');
  const canManage = can(['manage_settings', 'manage_intelligence_targets']);

  const [items, setItems] = useState<SalesTarget[]>([]);
  const [performance, setPerformance] = useState<TargetPerformance | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [reviseOpen, setReviseOpen] = useState<SalesTarget | null>(null);
  const [periodType, setPeriodType] = useState<TargetPeriodType>('DAILY');
  const [scopeType, setScopeType] = useState<TargetScopeType>(viewMode === 'global' ? 'GLOBAL' : 'BRANCH');
  const [targetValue, setTargetValue] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!allowed) return;
    setLoading(true);
    setError(null);
    try {
      const scope_type: TargetScopeType = viewMode === 'global' ? 'GLOBAL' : 'BRANCH';
      const [list, perf] = await Promise.all([
        intelligenceTargetsAPI.list(),
        intelligenceTargetsAPI.performance({
          scope_type,
          period_type: periodType,
          ...(scope_type === 'BRANCH' && activeBranch?.id ? { branch_id: activeBranch.id } : {}),
        }),
      ]);
      setItems(list);
      setPerformance(perf);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [allowed, viewMode, activeBranch?.id, periodType]);

  useEffect(() => {
    void load();
  }, [load]);

  const createTarget = async () => {
    const value = Number(targetValue);
    if (!Number.isFinite(value) || value <= 0) {
      setError('أدخل قيمة هدف موجبة');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const today = new Date().toISOString().slice(0, 10);
      await intelligenceTargetsAPI.create({
        scope_type: scopeType,
        period_type: periodType,
        period_start: today,
        target_value: String(value),
        reason: reason.trim() || undefined,
        ...(scopeType === 'BRANCH' && activeBranch?.id ? { branch_id: activeBranch.id } : {}),
      });
      setCreateOpen(false);
      setTargetValue('');
      setReason('');
      await load();
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const reviseTarget = async () => {
    if (!reviseOpen) return;
    const value = Number(targetValue);
    if (!Number.isFinite(value) || value <= 0 || !reason.trim()) {
      setError('قيمة الهدف وسبب التعديل مطلوبان');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await intelligenceTargetsAPI.revise(reviseOpen.id, { target_value: String(value), reason: reason.trim() });
      setReviseOpen(null);
      setTargetValue('');
      setReason('');
      await load();
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const achievement = useMemo(() => {
    if (performance?.achievement_percent == null) return '—';
    return `${Number(performance.achievement_percent).toFixed(1)}%`;
  }, [performance]);

  if (!allowed) {
    return (
      <ListScreenLayout title="أهداف المبيعات" onBack={navigation.goBack}>
        <AppBanner tone="warning" message="تتطلب هذه الشاشة صلاحية view_reports." />
      </ListScreenLayout>
    );
  }

  return (
    <ListScreenLayout
      title="أهداف المبيعات"
      subtitle="أهداف صافي المبيعات من الخادم"
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
      fab={canManage ? { onPress: () => setCreateOpen(true), label: 'هدف جديد' } : undefined}
      hero={{
        eyebrow: 'Intelligence',
        title: 'الأهداف',
        stats: [
          { label: 'التحقق', value: achievement },
          { label: 'الفعلي', value: performance?.actual?.amount != null ? money(performance.actual.amount) : '—' },
          { label: 'الهدف', value: performance?.target?.amount != null ? money(performance.target.amount) : '—' },
        ],
        compact: true,
      }}
    >
      {error ? <AppBanner tone="danger" message={error} /> : null}

      <View style={{ gap: spacing.md, marginBottom: spacing.md }}>
        <AppSelect
          label="نوع الفترة"
          value={periodType}
          onChange={(v) => setPeriodType((v as TargetPeriodType) || 'DAILY')}
          options={[
            { label: 'يومي', value: 'DAILY' },
            { label: 'أسبوعي', value: 'WEEKLY' },
            { label: 'شهري', value: 'MONTHLY' },
          ]}
        />
        <MadarSection title="أداء الفترة الحالية">
          <MadarSurface>
            <Text>الحالة: {performance?.evaluation_state ?? '—'}</Text>
            <Text style={{ marginTop: spacing.xs }}>
              المتبقي: {performance?.remaining_amount != null ? money(performance.remaining_amount) : '—'}
            </Text>
            <Text style={{ marginTop: spacing.xs }}>الطلبات: {performance?.actual?.orders_count ?? '—'}</Text>
          </MadarSurface>
        </MadarSection>
      </View>

      <ResourceList
        data={items}
        loading={loading}
        refreshing={loading}
        error={null}
        onRefresh={() => void load()}
        emptyTitle="لا أهداف مُعدّة"
        emptyCtaLabel={canManage ? 'إنشاء هدف' : undefined}
        onEmptyCta={canManage ? () => setCreateOpen(true) : undefined}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <DenseRow
            primary={`${money(item.target_value)} · ${item.period_type}`}
            secondary={`${item.scope_type}${item.branch_id ? ` · ${item.branch_id}` : ''} · ${asText(item.period_start)} → ${asText(item.period_end)}`}
            status={<AppBadge label={`r${item.revision}`} tone="info" />}
            onPress={
              canManage
                ? () => {
                    setReviseOpen(item);
                    setTargetValue(String(item.target_value));
                    setReason('');
                  }
                : undefined
            }
          />
        )}
      />

      <AppBottomSheet visible={createOpen} onClose={() => setCreateOpen(false)}>
        <View style={{ gap: spacing.md }}>
          <AppSelect
            label="النطاق"
            value={scopeType}
            onChange={(v) => setScopeType((v as TargetScopeType) || 'BRANCH')}
            options={[
              { label: 'فرع', value: 'BRANCH' },
              { label: 'عام', value: 'GLOBAL' },
            ]}
          />
          <AppInput label="قيمة الهدف" value={targetValue} onChangeText={setTargetValue} keyboardType="decimal-pad" />
          <AppInput label="سبب (اختياري)" value={reason} onChangeText={setReason} />
          <AppButton title={busy ? 'جاري الحفظ...' : 'إنشاء'} onPress={() => void createTarget()} disabled={busy} />
        </View>
      </AppBottomSheet>

      <AppBottomSheet visible={!!reviseOpen} onClose={() => setReviseOpen(null)}>
        <View style={{ gap: spacing.md }}>
          <Text>تعديل الهدف · {user?.name ?? ''}</Text>
          <AppInput label="القيمة الجديدة" value={targetValue} onChangeText={setTargetValue} keyboardType="decimal-pad" />
          <AppInput label="سبب التعديل" value={reason} onChangeText={setReason} />
          <AppButton title={busy ? 'جاري الحفظ...' : 'حفظ التعديل'} onPress={() => void reviseTarget()} disabled={busy} />
        </View>
      </AppBottomSheet>
    </ListScreenLayout>
  );
}
