import React, { useEffect, useState } from 'react';
import { couponsAPI } from '@/api/coupons';
import { FormScreenLayout } from '@/components/layout';
import { FormSection, SwitchRow } from '@/components/forms/FormSection';
import { AppBanner, AppErrorState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { AppAmountInput, AppButton, AppDatePicker, AppInput, AppSelect } from '@/components/ui';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { hasFeature, hasPermission } from '@/utils/permissions';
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
  const canManage = hasPermission(user, 'manage_coupons') && hasFeature(user, 'coupons');
  const toast = useToast();

  const [loading, setLoading] = useState(Boolean(id));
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
  const [origStartsAt, setOrigStartsAt] = useState<{ ymd: string; raw: string } | null>(null);
  const [origExpiresAt, setOrigExpiresAt] = useState<{ ymd: string; raw: string } | null>(null);
  const [branchId, setBranchId] = useState(viewMode === 'branch' && branch?.id ? String(branch.id) : '');
  const [loadedIsGlobalCoupon, setLoadedIsGlobalCoupon] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isGlobalBlockedInBranchView = Boolean(id) && viewMode === 'branch' && loadedIsGlobalCoupon;

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }
    let mounted = true;
    setLoading(true);
    void couponsAPI
      .get(id)
      .then((res) => {
        if (!mounted) return;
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
        const rawStarts = c.starts_at ? String(c.starts_at) : '';
        const rawExpires = c.expires_at ? String(c.expires_at) : '';
        const normStarts = rawStarts ? normalizeYmd(rawStarts) : '';
        const normExpires = rawExpires ? normalizeYmd(rawExpires) : '';
        setStartsAt(normStarts);
        setExpiresAt(normExpires);
        setOrigStartsAt(rawStarts ? { ymd: normStarts, raw: rawStarts } : null);
        setOrigExpiresAt(rawExpires ? { ymd: normExpires, raw: rawExpires } : null);
        setLoadedIsGlobalCoupon(c.branch_id == null);
        setBranchId(c.branch_id ? String(c.branch_id) : '');
        setIsActive(c.is_active !== false);
      })
      .catch((err) => {
        if (mounted) setError(normalizeApiError(err).message);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [id]);

  const save = async () => {
    if (!canManage) {
      setError('ليس لديك صلاحية لإدارة الكوبونات.');
      return;
    }
    if (isGlobalBlockedInBranchView) {
      setError('لا يمكن تعديل كوبون شامل لكل الفروع أثناء العمل داخل فرع واحد.');
      return;
    }
    if (!code.trim() || !name.trim()) {
      setError('أدخل كود واسم الكوبون.');
      return;
    }
    const parsedVal = Number(value);
    if (!Number.isFinite(parsedVal) || parsedVal <= 0) {
      setError('أدخل قيمة خصم موجبة أكبر من صفر.');
      return;
    }
    if (type === 'percentage' && parsedVal > 100) {
      setError('نسبة الخصم لا يمكن أن تتجاوز 100%.');
      return;
    }
    if (startsAt.trim() && expiresAt.trim() && expiresAt.trim() < startsAt.trim()) {
      setError('تاريخ الانتهاء يجب أن يكون مساوياً أو لاحقاً لتاريخ البداية.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const effectiveStarts = startsAt.trim()
        ? (origStartsAt && startsAt.trim() === origStartsAt.ymd ? origStartsAt.raw : startsAt.trim())
        : null;
      const effectiveExpires = expiresAt.trim()
        ? (origExpiresAt && expiresAt.trim() === origExpiresAt.ymd ? origExpiresAt.raw : expiresAt.trim())
        : null;
      const effectiveBranch =
        viewMode === 'branch' && branch?.id
          ? String(branch.id)
          : branchId.trim() || null;
      const payload: Record<string, unknown> = {
        code: code.trim().toUpperCase(),
        name: name.trim(),
        description: description.trim() || null,
        type,
        value: parsedVal,
        min_order_amount: minOrder.trim() ? Number(minOrder) : null,
        max_discount_amount: maxDiscount.trim() ? Number(maxDiscount) : null,
        max_uses: maxUses.trim() ? Number(maxUses) : null,
        max_uses_per_customer: maxUsesPerCustomer.trim() ? Number(maxUsesPerCustomer) : null,
        starts_at: effectiveStarts,
        expires_at: effectiveExpires,
        branch_id: effectiveBranch,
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

  if (loading) {
    return (
      <FormScreenLayout title={id ? 'تعديل كوبون' : 'كوبون جديد'} onBack={navigation.goBack}>
        <AppLoadingState />
      </FormScreenLayout>
    );
  }

  return (
    <FormScreenLayout
      title={id ? 'تعديل كوبون' : 'كوبون جديد'}
      onBack={navigation.goBack}
      onSave={canManage && !isGlobalBlockedInBranchView ? () => void save() : undefined}
      saveLoading={busy}
      onDelete={id && canManage && !isGlobalBlockedInBranchView ? () => setDeleteConfirm(true) : undefined}
    >
      {isGlobalBlockedInBranchView ? (
        <AppBanner
          tone="warning"
          message="هذا كوبون شامل لكل الفروع. لتعديله أو حذفه، انتقل إلى وضع «كل الفروع»."
        />
      ) : null}
      {error ? <AppErrorState message={error} /> : null}
      <FormSection title="بيانات الكوبون" icon="local-offer">
        <AppInput label="الكود *" value={code} onChangeText={setCode} autoCapitalize="characters" editable={canManage && !id} placeholder="SAVE15" />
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
        <AppAmountInput label="الحد الأدنى للطلب (اختياري)" value={minOrder} onChangeText={setMinOrder} editable={canManage && !isGlobalBlockedInBranchView} />
        <AppAmountInput label="أقصى قيمة للخصم (اختياري)" value={maxDiscount} onChangeText={setMaxDiscount} editable={canManage && !isGlobalBlockedInBranchView} />
        <AppInput label="الحد الأقصى لمرات الاستخدام (اختياري)" value={maxUses} onChangeText={setMaxUses} keyboardType="number-pad" editable={canManage && !isGlobalBlockedInBranchView} />
        <AppInput label="أقصى استخدام لكل عميل (اختياري)" value={maxUsesPerCustomer} onChangeText={setMaxUsesPerCustomer} keyboardType="number-pad" editable={canManage && !isGlobalBlockedInBranchView} />
        <AppDatePicker label="تاريخ البداية (اختياري)" value={startsAt} onChange={setStartsAt} />
        <AppDatePicker label="تاريخ الانتهاء (اختياري)" value={expiresAt} onChange={setExpiresAt} minDate={startsAt || undefined} />
        <AppSelect
          label="نطاق الفرع"
          value={viewMode === 'branch' && !loadedIsGlobalCoupon && branch?.id ? String(branch.id) : branchId}
          options={[{ label: 'كل الفروع', value: '' }, ...branches.map((b) => ({ label: b.name, value: String(b.id) }))]}
          onChange={setBranchId}
          disabled={viewMode === 'branch'}
        />
        <SwitchRow label="الكوبون نشط" value={isActive} onValueChange={setIsActive} disabled={!canManage || isGlobalBlockedInBranchView} />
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
