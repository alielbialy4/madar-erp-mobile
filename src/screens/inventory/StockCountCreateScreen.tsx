import React, { useCallback, useEffect, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { stockCountsAPI } from '@/api/stockCounts';
import { inventoryAPI } from '@/api/inventory';
import { AppScreen, FormScreenLayout } from '@/components/layout';
import { FormSection } from '@/components/forms/FormSection';
import { AppBanner } from '@/components/feedback/AppBanner';
import { AppBadge, AppInput, AppSelect } from '@/components/ui';
import type { SelectOption } from '@/components/ui/AppSelect';
import { ConfirmDialog, AppErrorState, AppLoadingState, useToast } from '@/components/feedback';
import { extractArray } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { useInventoryScope } from '@/hooks/useInventoryScope';
import { useBranchStore } from '@/store/branchStore';
import type { MoreStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'StockCountCreate'>;

const STANDALONE_BRANCH_KEY = '__standalone__';

export function StockCountCreateScreen({ navigation }: { navigation: Nav }) {
  const toast = useToast();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const { canOperateDocuments, isGlobalView, effectiveBranchId } = useInventoryScope();
  const branches = useBranchStore((s) => s.branches);
  const [branchId, setBranchId] = useState<string>(effectiveBranchId ?? branches[0]?.id ?? '');
  const [allWarehouses, setAllWarehouses] = useState<Record<string, unknown>[]>([]);
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);

  useEffect(() => {
    if (!canOperateDocuments) {
      setLoading(false);
      return;
    }
    void inventoryAPI.warehouses().then((res) => {
      const list = extractArray<Record<string, unknown>>(res);
      setAllWarehouses(list);
      if (list.length === 1) setWarehouseId(String(list[0].id));
      setLoading(false);
    }).catch((err) => {
      setError(normalizeApiError(err).message);
      setLoading(false);
    });
  }, [canOperateDocuments]);

  const hasStandaloneWarehouses = React.useMemo(
    () =>
      allWarehouses.some((w) => {
        const wBranch = String(w.branch_id ?? (w.branch as Record<string, unknown> | undefined)?.id ?? '');
        return !wBranch;
      }),
    [allWarehouses],
  );

  const branchSelectOptions = React.useMemo<SelectOption[]>(() => {
    const opts = branches.map((b) => ({ label: b.name, value: String(b.id) }));
    if (isGlobalView && hasStandaloneWarehouses) {
      opts.push({ label: 'مخازن مستقلة (بدون فرع)', value: STANDALONE_BRANCH_KEY });
    }
    return opts;
  }, [branches, hasStandaloneWarehouses, isGlobalView]);

  const scopedWarehouses = React.useMemo<SelectOption[]>(() => {
    const targetBranch = isGlobalView ? branchId : effectiveBranchId;
    const filtered = targetBranch
      ? allWarehouses.filter((w) => {
          const wBranch = String(w.branch_id ?? (w.branch as Record<string, unknown> | undefined)?.id ?? '');
          if (targetBranch === STANDALONE_BRANCH_KEY) return !wBranch;
          return wBranch === targetBranch;
        })
      : allWarehouses;
    return filtered.map((w) => ({ label: String(w.name), value: String(w.id) }));
  }, [allWarehouses, branchId, effectiveBranchId, isGlobalView]);

  useEffect(() => {
    if (scopedWarehouses.length === 0) {
      if (warehouseId !== null) setWarehouseId(null);
      return;
    }
    if (!isGlobalView) {
      if (warehouseId !== scopedWarehouses[0].value) {
        setWarehouseId(scopedWarehouses[0].value);
      }
      return;
    }
    if (scopedWarehouses.length === 1 && !warehouseId) {
      setWarehouseId(scopedWarehouses[0].value);
    } else if (warehouseId && !scopedWarehouses.some((w) => w.value === warehouseId)) {
      setWarehouseId(scopedWarehouses[0]?.value ?? null);
    }
  }, [isGlobalView, scopedWarehouses, warehouseId]);

  const submit = useCallback(async () => {
    if (!warehouseId) return;
    setConfirmVisible(false);
    setSubmitting(true);
    try {
      const rawTargetBranch = isGlobalView ? branchId : effectiveBranchId;
      const selectedWarehouseObj = allWarehouses.find((w) => String(w.id) === String(warehouseId));
      const warehouseBranchId = String(
        selectedWarehouseObj?.branch_id ??
          (selectedWarehouseObj?.branch as Record<string, unknown> | undefined)?.id ??
          '',
      );
      const effectivePayloadBranch =
        rawTargetBranch === STANDALONE_BRANCH_KEY || !warehouseBranchId
          ? undefined
          : rawTargetBranch || warehouseBranchId || undefined;
      const res = await stockCountsAPI.create({
        warehouse_id: warehouseId,
        notes: notes.trim() || undefined,
        ...(effectivePayloadBranch ? { branch_id: effectivePayloadBranch } : {}),
      });
      const data = (res as { data?: Record<string, unknown> }).data ?? res;
      const id = String((data as Record<string, unknown>).id ?? '');
      if (id) {
        navigation.replace('StockCountDetail', { id });
      } else {
        toast.success('تم إنشاء جلسة الجرد');
        navigation.goBack();
      }
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  }, [allWarehouses, branchId, effectiveBranchId, isGlobalView, navigation, notes, toast, warehouseId]);

  if (!canOperateDocuments) {
    return (
      <AppScreen title="جرد جديد" onBack={navigation.goBack}>
        <AppErrorState message="لا تملك صلاحية إنشاء جلسات الجرد." />
      </AppScreen>
    );
  }

  if (loading) {
    return (
      <AppScreen title="جرد جديد" onBack={navigation.goBack}>
        <AppLoadingState />
      </AppScreen>
    );
  }

  if (error) {
    return (
      <AppScreen title="جرد جديد" onBack={navigation.goBack}>
        <AppErrorState message={error} />
      </AppScreen>
    );
  }

  return (
    <FormScreenLayout
      title="جرد جديد"
      subtitle="إنشاء جلسة تشغيلية لحصر الرصيد الفعلي"
      onBack={navigation.goBack}
      heroBadge={
        <View style={{ alignSelf: 'flex-start' }}>
          <AppBadge label="جلسة مسودة" tone="info" />
        </View>
      }
      heroTitle="بدء جلسة جرد مخزني"
      heroSubtitle="اختر نطاق الجرد أولاً. ستُحفظ الجلسة كمسودة قبل إدخال الكميات ومراجعة الفروقات."
      saveLabel="بدء الجرد"
      onSave={() => setConfirmVisible(true)}
      saveLoading={submitting}
      saveDisabled={!warehouseId || submitting}
      onCancel={navigation.goBack}
    >
      <AppBanner
        tone="info"
        message="إنشاء الجلسة لا يغيّر المخزون. الأثر الفعلي يحدث فقط عند مراجعة الجرد وترحيله."
      />
      <FormSection
        title="نطاق الجرد والتعليمات"
        subtitle="المستودع الذي ستتم مقارنة كمياته الدفترية بالكميات الفعلية"
        icon="warehouse"
      >
        <View style={isTablet && isGlobalView && branchSelectOptions.length > 1 ? { ...flexRow, gap: spacing.md } : { gap: spacing.md }}>
          {isGlobalView && branchSelectOptions.length > 1 ? (
            <View style={{ flex: 1 }}>
              <AppSelect
                label="الفرع"
                value={branchId}
                options={branchSelectOptions}
                onChange={(nextBranch) => {
                  setBranchId(nextBranch || '');
                  setWarehouseId(null);
                }}
                required
              />
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            <AppSelect
              label="المستودع"
              value={warehouseId}
              options={scopedWarehouses}
              onChange={setWarehouseId}
              disabled={!isGlobalView && scopedWarehouses.length <= 1}
              required
            />
          </View>
        </View>
        {!isGlobalView && scopedWarehouses.length === 0 ? (
          <AppBanner
            tone="warning"
            message="لا يوجد مستودع افتراضي نشط مرتبط بالفرع الحالي. عيّن مستودعاً افتراضياً للفرع أولاً."
          />
        ) : null}
        <AppInput
          label="ملاحظات وتعليمات الفريق (اختياري)"
          value={notes}
          onChangeText={setNotes}
          placeholder="مثال: جرد نهاية الوردية أو مراجعة رف محدد"
        />
      </FormSection>
      <ConfirmDialog
        visible={confirmVisible}
        title="بدء جلسة جرد"
        message="سيتم إنشاء جلسة جرد مسودة يمكنك إدخال الكميات فيها ثم ترحيلها."
        confirmLabel="إنشاء"
        loading={submitting}
        onCancel={() => setConfirmVisible(false)}
        onConfirm={() => void submit()}
      />
    </FormScreenLayout>
  );
}
