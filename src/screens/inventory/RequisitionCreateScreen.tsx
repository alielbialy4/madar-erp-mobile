import React, { useEffect, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { requisitionsAPI } from '@/api/requisitions';
import { AppScreen, FormScreenLayout } from '@/components/layout';
import { FormSection } from '@/components/forms/FormSection';
import { InventoryProductSearch } from '@/components/inventory/InventoryProductSearch';
import { InventoryLineItemCard } from '@/components/inventory/InventoryLineItemCard';
import { AppBadge, AppInput, AppSelect } from '@/components/ui';
import { AppBanner, AppEmptyState, AppErrorState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { useBranchStore } from '@/store/branchStore';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import type { MoreStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'RequisitionCreate'>;
type Route = RouteProp<MoreStackParamList, 'RequisitionCreate'>;

type Line = { product_id: number; product_name: string; quantity: string };

function isPositiveIntegerText(value: string): boolean {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return false;
  return Number(trimmed) >= 1;
}

export function RequisitionCreateScreen({ navigation, route }: { navigation: Nav; route: Route }) {
  const toast = useToast();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const editId = route.params?.id;
  const isEdit = Boolean(editId);
  const viewMode = useBranchStore((s) => s.viewMode);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const branches = useBranchStore((s) => s.branches);
  const isGlobal = viewMode === 'global';

  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [branchId, setBranchId] = useState<string>(activeBranch?.id ?? branches[0]?.id ?? '');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);

  useEffect(() => {
    if (!editId) return;
    let alive = true;
    setLoading(true);
    setLoadError(null);
    requisitionsAPI
      .get(editId)
      .then((res) => {
        if (!alive) return;
        const doc = extractData<Record<string, unknown>>(res);
        if (!doc) {
          setLoadError('تعذر تحميل مسودة الطلب');
          return;
        }
        if (doc.branch_id) setBranchId(String(doc.branch_id));
        setNotes(doc.notes != null ? String(doc.notes) : '');
        const docItems = Array.isArray(doc.items) ? (doc.items as Record<string, unknown>[]) : [];
        setLines(
          docItems.map((it) => ({
            product_id: Number(it.product_id),
            product_name: String((it.product as Record<string, unknown> | undefined)?.name ?? it.product_name ?? 'منتج'),
            quantity: String(Math.max(1, Math.round(Number(it.quantity ?? 1)))),
          })),
        );
      })
      .catch((err) => {
        if (alive) setLoadError(normalizeApiError(err).message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [editId]);

  const canSubmit =
    (!isGlobal || isEdit || Boolean(branchId)) &&
    lines.length > 0 &&
    lines.every((line) => isPositiveIntegerText(line.quantity));

  const addProduct = (p: { id: number; name?: string }) => {
    if (lines.some((l) => l.product_id === p.id)) return;
    setLines([...lines, { product_id: p.id, product_name: p.name ?? 'منتج', quantity: '1' }]);
  };

  const submit = async () => {
    if (!lines.length) {
      toast.show('أضف منتجاً واحداً على الأقل', 'warning');
      return;
    }
    if (!lines.every((l) => isPositiveIntegerText(l.quantity))) {
      toast.show('يجب أن تكون الكمية عدداً صحيحاً (١ أو أكثر)', 'warning');
      return;
    }
    if (!isEdit && isGlobal && !branchId) {
      toast.show('اختر الفرع الطالب', 'warning');
      return;
    }
    setConfirmVisible(false);
    setSubmitting(true);
    try {
      const itemsPayload = lines.map((l) => ({
        product_id: l.product_id,
        quantity: parseInt(l.quantity.trim(), 10),
      }));
      if (isEdit && editId) {
        await requisitionsAPI.update(editId, {
          notes: notes.trim() || undefined,
          items: itemsPayload,
        });
        toast.success('تم تحديث مسودة الطلب');
        navigation.goBack();
        return;
      }
      const res = await requisitionsAPI.create({
        ...(isGlobal && branchId ? { branch_id: branchId } : activeBranch?.id ? { branch_id: activeBranch.id } : {}),
        notes: notes.trim() || undefined,
        items: itemsPayload,
      });
      const data = (res as { data?: Record<string, unknown> }).data ?? res;
      const id = String((data as Record<string, unknown>).id ?? '');
      toast.success('تم إنشاء الطلب');
      if (id) navigation.replace('RequisitionDetail', { id });
      else navigation.goBack();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <AppScreen title={isEdit ? 'تعديل طلب توريد' : 'طلب توريد جديد'} onBack={navigation.goBack}>
        <AppLoadingState />
      </AppScreen>
    );
  }

  if (loadError) {
    return (
      <AppScreen title="تعديل طلب توريد" onBack={navigation.goBack}>
        <AppErrorState message={loadError} onRetry={navigation.goBack} />
      </AppScreen>
    );
  }

  return (
    <FormScreenLayout
      title={isEdit ? 'تعديل مسودة طلب توريد' : 'طلب توريد جديد'}
      subtitle="تجهيز احتياج داخلي للمراجعة والتوريد"
      onBack={navigation.goBack}
      heroBadge={
        <View style={{ alignSelf: 'flex-start' }}>
          <AppBadge label={isEdit ? 'تعديل مسودة' : 'طلب داخلي'} tone="info" />
        </View>
      }
      heroTitle={isEdit ? 'تعديل مسودة الطلب' : 'احتياج المخزون'}
      heroSubtitle="أضف الأصناف المطلوبة وحدد الكمية الصحيحة لكل صنف قبل إرسال الطلب للمراجعة."
      heroAmount={`${lines.length} صنف`}
      saveLabel={isEdit ? 'حفظ التعديلات' : 'مراجعة وإرسال الطلب'}
      onSave={() => setConfirmVisible(true)}
      saveLoading={submitting}
      saveDisabled={!canSubmit || submitting}
      onCancel={navigation.goBack}
    >
      <AppBanner
        tone="info"
        message="إنشاء الطلب لا يغيّر الرصيد. سيبقى الطلب ضمن دورة المراجعة حتى اعتماده وتنفيذه."
      />
      <FormSection
        title="سياق الطلب والفرع"
        subtitle="الفرع الطالب وملاحظات الاحتياج"
        icon="assignment"
      >
        <View style={isTablet && isGlobal && !isEdit ? { ...flexRow, gap: spacing.md } : { gap: spacing.md }}>
          {isGlobal && !isEdit ? (
            <View style={{ flex: 1 }}>
              <AppSelect
                label="الفرع الطالب"
                value={branchId}
                options={branches.map((b) => ({ label: b.name, value: String(b.id) }))}
                onChange={(val) => setBranchId(val || '')}
                required
              />
            </View>
          ) : null}
          <View style={{ flex: 1.4 }}>
            <AppInput
              label="ملاحظات وتوضيح الاحتياج (اختياري)"
              value={notes}
              onChangeText={setNotes}
              placeholder="سبب الاحتياج أو الموعد المطلوب"
            />
          </View>
        </View>
      </FormSection>
      <FormSection
        title={`الأصناف المطلوبة (${lines.length})`}
        subtitle="ابحث عن الصنف ثم اضغط لإضافته إلى الطلب"
        icon="inventory-2"
      >
        <InventoryProductSearch onSelect={addProduct} />
        {lines.length === 0 ? (
          <AppEmptyState
            title="لم تضف أصنافًا بعد"
            message="استخدم البحث أعلاه لبناء قائمة الاحتياج."
          />
        ) : null}
        {lines.map((line, index) => (
          <InventoryLineItemCard
            key={line.product_id}
            title={line.product_name}
            onRemove={() => setLines((current) => current.filter((_, itemIndex) => itemIndex !== index))}
          >
            <AppInput
              label="الكمية المطلوبة"
              keyboardType="number-pad"
              value={line.quantity}
              onChangeText={(v) => {
                const digitsOnly = v.replace(/[^\d]/g, '');
                const next = [...lines];
                next[index] = { ...line, quantity: digitsOnly };
                setLines(next);
              }}
              error={isPositiveIntegerText(line.quantity) ? undefined : 'أدخل عدداً صحيحاً أكبر من صفر'}
            />
          </InventoryLineItemCard>
        ))}
      </FormSection>
      <ConfirmDialog
        visible={confirmVisible}
        title={isEdit ? 'حفظ المسودة' : 'إنشاء طلب'}
        message={`سيتم حفظ الطلب المحتوي على ${lines.length} صنف دون تغيير رصيد المخزون الآن.`}
        confirmLabel={isEdit ? 'حفظ' : 'إرسال الطلب'}
        loading={submitting}
        onCancel={() => setConfirmVisible(false)}
        onConfirm={() => void submit()}
      />
    </FormScreenLayout>
  );
}
