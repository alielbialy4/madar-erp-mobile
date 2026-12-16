import React, { useEffect, useMemo, useState } from 'react';
import { couponsAPI } from '@/api/coupons';
import { FormScreenLayout } from '@/components/layout';
import { FormSection } from '@/components/forms';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { AppButton, AppDatePicker, AppInput, AppSelect } from '@/components/ui';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { hasPermission } from '@/utils/permissions';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { hapticError, hapticSuccess } from '@/utils/haptics';
import { buildCouponFormPayload } from '@/utils/couponFormPayload';
import { emitDomainInvalidation } from '@/services/cache/domainInvalidation';

export function CouponFormScreen({ route, navigation }: { route: any; navigation: any }) {
  const id = route.params?.id as string | undefined;
  const user = useAuthStore((s) => s.user);
  const branch = useBranchStore((s) => s.activeBranch);
  const branches = useBranchStore((s) => s.branches);
  const branchOptions = useMemo(
    () => [
      { label: 'كل الفروع', value: '' },
      ...branches.map((b) => ({ label: b.name, value: String(b.id) })),
    ],
    [branches],
  );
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
  const [branchId, setBranchId] = useState(branch?.id ?? '');
  const [isActive, setIsActive] = useState('1');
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
      setStartsAt(c.starts_at ? String(c.starts_at).slice(0, 10) : '');
      setExpiresAt(c.expires_at ? String(c.expires_at).slice(0, 10) : '');
      setBranchId(String(c.branch_id ?? ''));
      setIsActive(c.is_active === false ? '0' : '1');
    });
  }, [id]);

  const save = async () => {
    if (!canManage) {
      setError('ليس لديك صلاحية لتنفيذ هذه العملية.');
      return;
    }
    if (!code.trim() || !name.trim()) {
      setError('أدخل الكود والاسم');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const payload = buildCouponFormPayload({
        code,
        name,
        description,
        type,
        value,
        minOrder,
        maxDiscount,
        maxUses,
        maxUsesPerCustomer,
        startsAt,
        expiresAt,
        branchId,
        isActive: isActive === '1',
      });
      if (id) await couponsAPI.update(id, payload);
      else await couponsAPI.create(payload);
      emitDomainInvalidation('marketing');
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
      emitDomainInvalidation('marketing');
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
      onDelete={id && canManage ? () => setDeleteConfirm(true) : undefined}
      saveLoading={busy}
    >
      <FormSection title="بيانات الكوبون" icon="local-offer">
        {error ? <AppInput label="خطأ" value={error} editable={false} /> : null}
        <AppInput label="الكود" value={code} onChangeText={setCode} autoCapitalize="characters" editable={canManage} />
        <AppInput label="الاسم" value={name} onChangeText={setName} editable={canManage} />
        <AppInput label="الوصف" value={description} onChangeText={setDescription} editable={canManage} />
        <AppSelect
          label="النوع"
          value={type}
          options={[
            { label: 'نسبة', value: 'percentage' },
            { label: 'مبلغ ثابت', value: 'fixed' },
          ]}
          onChange={setType}
        />
        <AppInput label="القيمة" value={value} onChangeText={setValue} keyboardType="decimal-pad" editable={canManage} />
        <AppInput label="حد أدنى للطلب" value={minOrder} onChangeText={setMinOrder} keyboardType="decimal-pad" editable={canManage} />
        <AppInput label="أقصى خصم" value={maxDiscount} onChangeText={setMaxDiscount} keyboardType="decimal-pad" editable={canManage} />
        <AppInput label="أقصى استخدامات" value={maxUses} onChangeText={setMaxUses} keyboardType="number-pad" editable={canManage} />
        <AppInput
          label="أقصى استخدام لكل عميل"
          value={maxUsesPerCustomer}
          onChangeText={setMaxUsesPerCustomer}
          keyboardType="number-pad"
          editable={canManage}
        />
        <AppDatePicker label="يبدأ في" value={startsAt} onChange={setStartsAt} disabled={!canManage} />
        <AppDatePicker label="ينتهي في" value={expiresAt} onChange={setExpiresAt} disabled={!canManage} />
        <AppSelect label="الفرع" value={branchId} options={branchOptions} onChange={setBranchId} />
        <AppSelect label="نشط" value={isActive} options={[{ label: 'نعم', value: '1' }, { label: 'لا', value: '0' }]} onChange={setIsActive} />
      </FormSection>
      <FormSection title="تقارير" icon="assessment">
        <AppButton title="تقرير الكوبونات" variant="secondary" onPress={() => navigation.navigate('ReportViewer', { reportId: 'marketing-coupons' })} />
      </FormSection>
      <ConfirmDialog
        visible={deleteConfirm}
        title="حذف الكوبون"
        message="حذف هذا الكوبون؟ لا يمكن التراجع."
        confirmLabel="حذف"
        onConfirm={() => void remove()}
        onCancel={() => setDeleteConfirm(false)}
        loading={busy}
      />
    </FormScreenLayout>
  );
}
