import React, { useEffect, useState } from 'react';
import { couponsAPI } from '@/api/coupons';
import { FormScreenLayout } from '@/components/layout';
import { FormSection, SwitchRow } from '@/components/forms/FormSection';
import { AppErrorState, ConfirmDialog, useToast } from '@/components/feedback';
import { AppAmountInput, AppButton, AppDatePicker, AppInput, AppSelect } from '@/components/ui';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { hasPermission } from '@/utils/permissions';
import { extractData } from '@/utils/data';
import { normalizeYmd } from '@/utils/dateLocal';
import { normalizeApiError } from '@/utils/errors';
import { hapticError, hapticSuccess } from '@/utils/haptics';

export function CouponFormScreen({ route, navigation }: { route: any; navigation: any }) {
  const id = route.params?.id as string | undefined;
  const user = useAuthStore((s) => s.user);
  const branches = useBranchStore((s) => s.branches);
  const branch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const canManage = hasPermission(user, ['manage_coupons', 'manage_settings']);
  const toast = useToast();

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState('percentage');
  const [value, setValue] = useState('');
  const [minOrder, setMinOrder] = useState('');
  const [maxDiscount, setMaxDiscount] = useState('');
  const [maxUses, setMaxUses] = useState('');
  const [maxUsesPerCustomer, setMaxUsesPerCustomer] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [branchId, setBranchId] = useState(viewMode === 'branch' && branch?.id ? String(branch.id) : '');
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    void couponsAPI.get(id).then((res) => {
      const c = extractData(res) as Record<string, unknown> | undefined;
      if (!c) return;
      setCode(String(c.code ?? ''));
      setName(String(c.name ?? ''));
      setDescription(String(c.description ?? ''));
      setType(String(c.type ?? 'percentage'));
      setValue(String(c.value ?? ''));
      setMinOrder(c.min_order_amount != null ? String(c.min_order_amount) : '');
      setMaxDiscount(c.max_discount_amount != null ? String(c.max_discount_amount) : '');
      setMaxUses(c.max_uses != null ? String(c.max_uses) : '');
      setMaxUsesPerCustomer(c.max_uses_per_customer != null ? String(c.max_uses_per_customer) : '');
      setStartsAt(c.starts_at ? normalizeYmd(String(c.starts_at)) : '');
      setExpiresAt(c.expires_at ? normalizeYmd(String(c.expires_at)) : '');
      setBranchId(c.branch_id ? String(c.branch_id) : '');
      setIsActive(c.is_active !== false);
    });
  }, [id]);

  const save = async () => {
    if (!canManage) {
      setError('ليس لديك صلاحية لإدارة الكوبونات.');
      return;
    }
    if (!code.trim() || !name.trim()) {
      setError('أدخل كود واسم الكوبون.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        code: code.trim().toUpperCase(),
        name: name.trim(),
        description: description.trim() || null,
        type,
        value: Number(value) || 0,
        min_order_amount: minOrder.trim() ? Number(minOrder) : null,
        max_discount_amount: maxDiscount.trim() ? Number(maxDiscount) : null,
        max_uses: maxUses.trim() ? Number(maxUses) : null,
        max_uses_per_customer: maxUsesPerCustomer.trim() ? Number(maxUsesPerCustomer) : null,
        starts_at: startsAt.trim() || null,
        expires_at: expiresAt.trim() || null,
        branch_id: branchId.trim() || null,
        is_active: isActive,
      };
      if (id) await couponsAPI.update(id, payload);
      else await couponsAPI.create(payload);
      toast.success(id ? 'تم تحديث الكوبون' : 'تم إنشاء الكوبون');
      void hapticSuccess();
      navigation.goBack();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setError(msg);
      toast.error(msg);
      void hapticError();
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!id || !canManage) return;
    setBusy(true);
    try {
      await couponsAPI.delete(id);
      toast.success('تم حذف الكوبون');
      void hapticSuccess();
      navigation.goBack();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setError(msg);
      toast.error(msg);
      void hapticError();
    } finally {
      setBusy(false);
      setDeleteConfirm(false);
    }
  };

  return (
    <FormScreenLayout
      title={id ? 'تعديل كوبون' : 'كوبون جديد'}
      onBack={navigation.goBack}
      onSave={canManage ? () => void save() : undefined}
      saveLoading={busy}
      onDelete={id && canManage ? () => setDeleteConfirm(true) : undefined}
    >
      {error ? <AppErrorState message={error} /> : null}
      <FormSection title="بيانات الكوبون" icon="local-offer">
        <AppInput label="الكود *" value={code} onChangeText={setCode} autoCapitalize="characters" editable={canManage} placeholder="SAVE15" />
        <AppInput label="الاسم *" value={name} onChangeText={setName} editable={canManage} />
        <AppInput label="الوصف (اختياري)" value={description} onChangeText={setDescription} multiline editable={canManage} />
        <AppSelect
          label="نوع الخصم *"
          value={type}
          options={[
            { label: 'نسبة (%)', value: 'percentage' },
            { label: 'مبلغ ثابت', value: 'fixed' },
          ]}
          onChange={setType}
        />
        {type === 'percentage' ? (
          <AppInput label="النسبة (%) *" value={value} onChangeText={setValue} keyboardType="decimal-pad" editable={canManage} placeholder="10" />
        ) : (
          <AppAmountInput label="قيمة الخصم *" value={value} onChangeText={setValue} editable={canManage} />
        )}
      </FormSection>

      <FormSection title="الحدود والقيود" icon="tune">
        <AppAmountInput label="الحد الأدنى للطلب (اختياري)" value={minOrder} onChangeText={setMinOrder} editable={canManage} />
        {type === 'percentage' ? (
          <AppAmountInput label="أقصى قيمة للخصم (اختياري)" value={maxDiscount} onChangeText={setMaxDiscount} editable={canManage} />
        ) : null}
        <AppInput label="الحد الأقصى لمرات الاستخدام (اختياري)" value={maxUses} onChangeText={setMaxUses} keyboardType="number-pad" editable={canManage} />
        <AppInput label="أقصى استخدام لكل عميل (اختياري)" value={maxUsesPerCustomer} onChangeText={setMaxUsesPerCustomer} keyboardType="number-pad" editable={canManage} />
        <AppDatePicker label="تاريخ البداية (اختياري)" value={startsAt} onChange={setStartsAt} />
        <AppDatePicker label="تاريخ الانتهاء (اختياري)" value={expiresAt} onChange={setExpiresAt} />
        <AppSelect
          label="نطاق الفرع"
          value={branchId}
          options={[{ label: 'كل الفروع', value: '' }, ...branches.map((b) => ({ label: b.name, value: String(b.id) }))]}
          onChange={setBranchId}
        />
        <SwitchRow label="الكوبون نشط" value={isActive} onValueChange={setIsActive} disabled={!canManage} />
      </FormSection>

      <FormSection title="تقارير" icon="assessment">
        <AppButton title="تقرير الكوبونات" variant="secondary" onPress={() => navigation.navigate('ReportViewer', { reportId: 'marketing-coupons' })} />
      </FormSection>

      <ConfirmDialog
        visible={deleteConfirm}
        title="حذف الكوبون"
        message="هل تريد حذف هذا الكوبون نهائياً؟"
        confirmLabel="حذف"
        onConfirm={() => void remove()}
        onCancel={() => setDeleteConfirm(false)}
        loading={busy}
      />
    </FormScreenLayout>
  );
}
