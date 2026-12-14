import React, { useEffect, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { reorderRulesAPI } from '@/api/reorderRules';
import { FormScreenLayout } from '@/components/layout';
import { FormSection, SwitchRow } from '@/components/forms/FormSection';
import { InventoryProductSearch } from '@/components/inventory/InventoryProductSearch';
import { AppBadge, AppInput, AppSelect } from '@/components/ui';
import { AppBanner, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { useBranchStore } from '@/store/branchStore';
import { normalizeApiError } from '@/utils/errors';
import { hapticError, hapticSuccess } from '@/utils/haptics';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import type { MoreStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'ReorderRuleForm'>;
type Route = RouteProp<MoreStackParamList, 'ReorderRuleForm'>;

export function ReorderRuleFormScreen({ navigation, route }: { navigation: Nav; route: Route }) {
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const editId = route.params?.id;
  const toast = useToast();
  const viewMode = useBranchStore((s) => s.viewMode);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const branches = useBranchStore((s) => s.branches);
  const isGlobal = viewMode === 'global';

  const [loadingRule, setLoadingRule] = useState(Boolean(editId));
  const [branchId, setBranchId] = useState<string>(activeBranch?.id ?? branches[0]?.id ?? '');
  const [productId, setProductId] = useState<number | null>(null);
  const [productName, setProductName] = useState('');
  const [threshold, setThreshold] = useState('0');
  const [reorderTo, setReorderTo] = useState('10');
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);

  useEffect(() => {
    if (!editId) return;
    let alive = true;
    setLoadingRule(true);
    void reorderRulesAPI
      .findById(editId)
      .then((row) => {
        if (!alive || !row) return;
        setProductId(Number(row.product_id));
        const p = row.product as Record<string, unknown> | undefined;
        setProductName(String(p?.name ?? row.product_name ?? ''));
        setThreshold(String(row.threshold ?? 0));
        setReorderTo(String(row.reorder_to ?? 1));
        setIsActive(row.is_active !== false);
        if (row.branch_id) setBranchId(String(row.branch_id));
      })
      .finally(() => {
        if (alive) setLoadingRule(false);
      });
    return () => {
      alive = false;
    };
  }, [editId]);

  const validateBeforeConfirm = () => {
    if (!productId) {
      toast.show('اختر منتجاً', 'warning');
      return;
    }
    if (!editId && isGlobal && !branchId) {
      toast.show('اختر الفرع لقاعدة إعادة الطلب', 'warning');
      return;
    }
    const minVal = Number(threshold);
    const targetVal = Number(reorderTo);
    if (!Number.isFinite(minVal) || minVal < 0) {
      toast.show('حد إعادة الطلب يجب أن يكون صفراً أو أكبر', 'warning');
      return;
    }
    if (!Number.isFinite(targetVal) || targetVal <= minVal) {
      toast.show('قيمة «إعادة الطلب إلى» يجب أن تكون أكبر من حد إعادة الطلب', 'warning');
      return;
    }
    setConfirmVisible(true);
  };

  const submit = async () => {
    if (!productId) return;
    setConfirmVisible(false);
    setSubmitting(true);
    try {
      if (editId) {
        await reorderRulesAPI.update(editId, {
          threshold: Number(threshold),
          reorder_to: Number(reorderTo),
          is_active: isActive,
        });
      } else {
        await reorderRulesAPI.create({
          product_id: productId,
          threshold: Number(threshold),
          reorder_to: Number(reorderTo),
          is_active: isActive,
          ...(isGlobal && branchId ? { branch_id: branchId } : activeBranch?.id ? { branch_id: activeBranch.id } : {}),
        });
      }
      toast.success('تم حفظ قاعدة إعادة الطلب');
      void hapticSuccess();
      navigation.goBack();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      toast.error(msg);
      void hapticError();
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingRule) {
    return (
      <FormScreenLayout title="تعديل قاعدة إعادة الطلب" onBack={navigation.goBack}>
        <AppLoadingState />
      </FormScreenLayout>
    );
  }

  return (
    <FormScreenLayout
      title={editId ? 'تعديل قاعدة إعادة الطلب' : 'قاعدة إعادة طلب جديدة'}
      subtitle="تنبيه وتوريد تلقائي عند انخفاض الرصيد"
      onBack={navigation.goBack}
      heroBadge={
        <View style={{ alignSelf: 'flex-start' }}>
          <AppBadge label={editId ? 'تعديل سياسة' : 'سياسة جديدة'} tone="info" />
        </View>
      }
      heroTitle={productName ? productName : 'ضبط حد إعادة الطلب'}
      heroSubtitle="حدد الحد الأدنى للكمية الذي يفعّل التنبيه، والكمية المستهدفة لإعادة التوريد."
      heroAmount={`\u2066${threshold || '0'} → ${reorderTo || '0'}\u2069`}
      saveLabel={editId ? 'حفظ التعديلات' : 'حفظ القاعدة'}
      onSave={validateBeforeConfirm}
      onCancel={navigation.goBack}
      saveLoading={submitting}
    >
      <AppBanner
        tone="info"
        message="تُستخدم قواعد إعادة الطلب لتمييز الأصناف تحت الحد واقتراح كميات التوريد المناسبة."
      />

      {!editId && isGlobal ? (
        <FormSection title="نطاق الفرع" subtitle="الفرع المرتبط بقاعدة التوريد" icon="store">
          <AppSelect
            label="الفرع"
            value={branchId}
            options={branches.map((b) => ({ label: b.name, value: String(b.id) }))}
            onChange={(val) => setBranchId(val || '')}
            required
          />
        </FormSection>
      ) : null}

      <FormSection
        title="الصنف المستهدف"
        subtitle={editId ? 'الصنف المرتبط بهذه القاعدة' : 'ابحث بالاسم أو الباركود لاختيار الصنف'}
        icon="inventory-2"
      >
        {!editId ? (
          <InventoryProductSearch
            onSelect={(p) => {
              setProductId(p.id);
              setProductName(p.name ?? '');
            }}
          />
        ) : null}
        {productName ? <AppInput label="المنتج المحدد" value={productName} editable={false} /> : null}
      </FormSection>

      <FormSection title="حدود الكمية وحالة التفعيل" subtitle="يجب أن تكون الكمية المستهدفة أكبر من الحد الأدنى" icon="rule">
        <View style={isTablet ? { ...flexRow, gap: spacing.md } : { gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <AppInput label="حد إعادة الطلب (الحد الأدنى) *" keyboardType="decimal-pad" value={threshold} onChangeText={setThreshold} />
          </View>
          <View style={{ flex: 1 }}>
            <AppInput label="إعادة الطلب إلى (الكمية المستهدفة) *" keyboardType="decimal-pad" value={reorderTo} onChangeText={setReorderTo} />
          </View>
        </View>
        <SwitchRow label="تفعيل القاعدة لمتابعة الرصيد تلقائياً" value={isActive} onValueChange={setIsActive} />
      </FormSection>

      <ConfirmDialog
        visible={confirmVisible}
        title="حفظ قاعدة إعادة الطلب"
        message={`المنتج: ${productName || '—'}\nالحد الأدنى: ${threshold} → الكمية المستهدفة: ${reorderTo}`}
        confirmLabel="حفظ"
        loading={submitting}
        onCancel={() => setConfirmVisible(false)}
        onConfirm={() => void submit()}
      />
    </FormScreenLayout>
  );
}
