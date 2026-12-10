import React, { useCallback, useEffect, useState } from 'react';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { stockCountsAPI } from '@/api/stockCounts';
import { inventoryAPI } from '@/api/inventory';
import { AppScreen, FormScreenLayout } from '@/components/layout';
import { FormSection } from '@/components/forms/FormSection';
import { AppBanner } from '@/components/feedback/AppBanner';
import { AppInput, AppSelect } from '@/components/ui';
import type { SelectOption } from '@/components/ui/AppSelect';
import { ConfirmDialog, AppErrorState, AppLoadingState, useToast } from '@/components/feedback';
import { extractArray } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { useInventoryScope } from '@/hooks/useInventoryScope';
import { useBranchStore } from '@/store/branchStore';
import type { MoreStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'StockCountCreate'>;

export function StockCountCreateScreen({ navigation }: { navigation: Nav }) {
  const toast = useToast();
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

  const scopedWarehouses = React.useMemo<SelectOption[]>(() => {
    const targetBranch = isGlobalView ? branchId : effectiveBranchId;
    const filtered = targetBranch
      ? allWarehouses.filter((w) => {
          const wBranch = String(w.branch_id ?? (w.branch as Record<string, unknown> | undefined)?.id ?? '');
          return !wBranch || wBranch === targetBranch;
        })
      : allWarehouses;
    return filtered.map((w) => ({ label: String(w.name), value: String(w.id) }));
  }, [allWarehouses, branchId, effectiveBranchId, isGlobalView]);

  const submit = useCallback(async () => {
    if (!warehouseId) return;
    setConfirmVisible(false);
    setSubmitting(true);
    try {
      const targetBranch = isGlobalView ? branchId : effectiveBranchId;
      const res = await stockCountsAPI.create({
        warehouse_id: warehouseId,
        notes: notes.trim() || undefined,
        ...(targetBranch ? { branch_id: targetBranch } : {}),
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
  }, [branchId, effectiveBranchId, isGlobalView, navigation, notes, toast, warehouseId]);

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
      heroTitle="جلسة جرد جديدة"
      heroSubtitle="اختر نطاق الجرد أولًا. ستُحفظ الجلسة كمسودة قبل إدخال الكميات."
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
        title="نطاق الجرد"
        subtitle="المستودع الذي ستتم مقارنة كمياته الدفترية بالكميات الفعلية"
        icon="warehouse"
      >
        {isGlobalView && branches.length > 1 ? (
          <AppSelect
            label="الفرع"
            value={branchId}
            options={branches.map((b) => ({ label: b.name, value: String(b.id) }))}
            onChange={(nextBranch) => {
              setBranchId(nextBranch || '');
              setWarehouseId(null);
            }}
            required
          />
        ) : null}
        <AppSelect
          label="المستودع"
          value={warehouseId}
          options={scopedWarehouses}
          onChange={setWarehouseId}
          required
        />
      </FormSection>
      <FormSection
        title="تعليمات الفريق"
        subtitle="معلومة اختيارية تظهر مع جلسة الجرد"
        icon="notes"
      >
        <AppInput
          label="ملاحظات"
          value={notes}
          onChangeText={setNotes}
          multiline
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
