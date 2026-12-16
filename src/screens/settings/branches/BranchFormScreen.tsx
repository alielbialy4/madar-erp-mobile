import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { branchesManageAPI } from '@/api/branchesManage';
import { warehousesAPI } from '@/api/inventory';
import { vaultsAPI } from '@/api/vaults';
import { FormScreenLayout } from '@/components/layout';
import { FormSection } from '@/components/forms';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { SettingsStatusBanner } from '@/components/settings/SettingsPrimitives';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { useBranchSettingsLocale } from '@/utils/branchSettingsCopy';
import { AppInput, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { emitDomainInvalidation } from '@/services/cache/domainInvalidation';
import { hasPermission } from '@/utils/permissions';
import { extractArray, extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { useColors } from '@/hooks/useColors';
import { hapticError, hapticSuccess } from '@/utils/haptics';
import type { SelectOption } from '@/components/ui/AppSelect';
import type { BranchManageRow } from '@/types/branches';

const STATUS_OPTS: SelectOption[] = [
  { label: 'نشط', value: 'active' },
  { label: 'غير نشط', value: 'inactive' },
];

const MAIN_OPTS: SelectOption[] = [
  { label: 'لا', value: '0' },
  { label: 'فرع رئيسي', value: '1' },
];

type FormState = {
  name: string;
  code: string;
  location: string;
  contact_phone: string;
  contact_email: string;
  status: 'active' | 'inactive';
  is_main: boolean;
  warehouse_id: string;
  vault_id: string;
  warehouse_name: string;
  vault_name: string;
};

const emptyForm = (): FormState => ({
  name: '',
  code: '',
  location: '',
  contact_phone: '',
  contact_email: '',
  status: 'active',
  is_main: false,
  warehouse_id: '',
  vault_id: '',
  warehouse_name: '',
  vault_name: '',
});

export function BranchFormScreen({ route, navigation }: { route: any; navigation: any }) {
  const c = useColors();
  const toast = useToast();
  const { t } = useBranchSettingsLocale();
  const id = route.params?.id as string | undefined;
  const isEdit = Boolean(id);
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, 'manage_branches');
  const loadBranches = useBranchStore((s) => s.loadBranches);

  const [form, setForm] = useState<FormState>(emptyForm);
  const [initialJson, setInitialJson] = useState<string>(() => (isEdit ? '' : JSON.stringify(emptyForm())));
  const [warehouseOptions, setWarehouseOptions] = useState<SelectOption[]>([]);
  const [vaultOptions, setVaultOptions] = useState<SelectOption[]>([]);
  const [loading, setLoading] = useState(isEdit);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState(false);

  const isDirty = useMemo(
    () => initialJson !== '' && JSON.stringify(form) !== initialJson,
    [form, initialJson],
  );
  const { confirmLeaveOpen, confirmLeave, cancelLeave, allowNextNavigation } = useUnsavedChangesGuard(
    navigation,
    isDirty && !busy,
  );

  const loadOptions = useCallback(async () => {
    try {
      const [whRes, vaultRes] = await Promise.all([
        warehousesAPI.list({ status: 'active', per_page: 100 } as never),
        vaultsAPI.list({ active_only: true, per_page: 100 } as never),
      ]);
      const warehouses = extractArray<{ id: string; name: string; branch?: { name: string } | null }>(whRes);
      setWarehouseOptions(
        warehouses.map((w) => ({
          label: `${w.name}${w.branch?.name ? ` (${w.branch.name})` : ''}`,
          value: String(w.id),
        })),
      );
      const vaults = extractArray<{ id: string; name: string; account_type?: string | null; is_active?: boolean | null }>(vaultRes)
        .filter((v) => v.is_active !== false && (!v.account_type || ['cash_vault', 'cash_drawer', 'cash'].includes(v.account_type)));
      setVaultOptions(vaults.map((v) => ({ label: v.name, value: String(v.id) })));
    } catch {
      setWarehouseOptions([]);
      setVaultOptions([]);
    }
  }, []);

  useEffect(() => {
    void loadOptions();
  }, [loadOptions]);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    branchesManageAPI
      .get(id)
      .then((res) => {
        const b = extractData<BranchManageRow>(res);
        if (!b) return;
        const nextForm: FormState = {
          name: b.name,
          code: b.code,
          location: b.location ?? '',
          contact_phone: b.contact_info?.phone ?? b.phone ?? '',
          contact_email: b.contact_info?.email ?? b.email ?? '',
          status: b.status === 'inactive' ? 'inactive' : 'active',
          is_main: Boolean(b.is_main),
          warehouse_id: String(b.warehouse_id ?? b.default_warehouse_id ?? b.default_warehouse?.id ?? ''),
          vault_id: String(b.vault_id ?? b.default_vault_id ?? b.default_vault?.id ?? ''),
          warehouse_name: '',
          vault_name: '',
        };
        setForm(nextForm);
        setInitialJson(JSON.stringify(nextForm));
      })
      .catch((err) => setError(normalizeApiError(err).message))
      .finally(() => setLoading(false));
  }, [id]);

  const patch = (partial: Partial<FormState>) => setForm((f) => ({ ...f, ...partial }));

  const save = async () => {
    if (!canManage) {
      setError('ليس لديك صلاحية تعديل بيانات الفروع');
      return;
    }
    if (!form.name.trim() || !form.code.trim()) {
      setError('الاسم والكود مطلوبان');
      return;
    }
    if (!isEdit && !form.warehouse_id && !form.warehouse_name.trim()) {
      setError('يجب اختيار مخزن أو كتابة اسم مخزن جديد');
      return;
    }
    if (!isEdit && !form.vault_id && !form.vault_name.trim()) {
      setError('يجب اختيار خزينة أو كتابة اسم خزينة جديدة');
      return;
    }

    setBusy(true);
    setError(null);
    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      code: form.code.trim(),
      location: form.location.trim() || null,
      contact_phone: form.contact_phone.trim() || null,
      contact_email: form.contact_email.trim() || null,
      status: form.status,
      is_main: form.is_main,
      warehouse_id: form.warehouse_id || undefined,
      vault_id: form.vault_id || undefined,
      warehouse_name: !form.warehouse_id && !isEdit ? form.warehouse_name.trim() || undefined : undefined,
      vault_name: !form.vault_id && !isEdit ? form.vault_name.trim() || undefined : undefined,
    };
    if (!isEdit) {
      payload.register_mode = 'legacy_shared_drawer';
    }

    try {
      if (isEdit && id) {
        await branchesManageAPI.update(id, payload);
      } else {
        await branchesManageAPI.create(payload);
      }
      await loadBranches();
      emitDomainInvalidation('branches', 'vaults', 'inventory');
      setInitialJson(JSON.stringify(form));
      allowNextNavigation();
      toast.success(isEdit ? 'تم تحديث بيانات الفرع' : 'تم إنشاء الفرع بنجاح');
      void hapticSuccess();
      if (isEdit && id) {
        navigation.navigate('BranchDetail', { id });
      } else {
        navigation.goBack();
      }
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
      await branchesManageAPI.delete(id);
      await loadBranches();
      emitDomainInvalidation('branches', 'vaults', 'inventory');
      toast.success('تم حذف الفرع');
      void hapticSuccess();
      navigation.navigate('BranchesList');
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

  if (!canManage) {
    return (
      <FormScreenLayout title={t('فرع', 'Branch')} onBack={navigation.goBack}>
        <Text>{t('ليس لديك صلاحية إدارة الفروع.', 'You do not have permission to manage branches.')}</Text>
      </FormScreenLayout>
    );
  }

  return (
    <FormScreenLayout
      title={isEdit ? t('تعديل بيانات الفرع', 'Edit Branch') : t('إضافة فرع جديد', 'New Branch')}
      onBack={navigation.goBack}
      onSave={() => void save()}
      saveLoading={busy}
      saveDisabled={busy || (isEdit && !isDirty)}
      saveLabel={isEdit && !isDirty ? t('لا توجد تغييرات', 'No changes') : t('حفظ', 'Save')}
      onDelete={isEdit && id ? () => setDeleteConfirm(true) : undefined}
    >
      {loading ? <Text>{t('جاري التحميل…', 'Loading…')}</Text> : null}
      <FormSection title={t('بيانات الفرع', 'Branch Details')} icon="store">
        {error ? <Text style={{ color: c.danger }}>{error}</Text> : null}
        <AppInput label={t('اسم الفرع *', 'Branch Name *')} value={form.name} onChangeText={(v) => patch({ name: v })} />
        <AppInput label={t('كود الفرع *', 'Branch Code *')} value={form.code} onChangeText={(v) => patch({ code: v })} editable={!isEdit} />
        <AppInput label={t('الموقع', 'Location')} value={form.location} onChangeText={(v) => patch({ location: v })} />
        <AppInput label={t('هاتف التواصل', 'Contact Phone')} value={form.contact_phone} onChangeText={(v) => patch({ contact_phone: v })} keyboardType="phone-pad" />
        <AppInput label={t('بريد التواصل', 'Contact Email')} value={form.contact_email} onChangeText={(v) => patch({ contact_email: v })} keyboardType="email-address" autoCapitalize="none" />
        <AppSelect
          label={t('الحالة', 'Status')}
          value={form.status}
          options={[
            { label: t('نشط', 'Active'), value: 'active' },
            { label: t('غير نشط', 'Inactive'), value: 'inactive' },
          ]}
          onChange={(v) => patch({ status: v as 'active' | 'inactive' })}
        />
        <AppSelect
          label={t('فرع رئيسي', 'Main Branch')}
          value={form.is_main ? '1' : '0'}
          options={[
            { label: t('نعم', 'Yes'), value: '1' },
            { label: t('لا', 'No'), value: '0' },
          ]}
          onChange={(v) => patch({ is_main: v === '1' })}
        />
      </FormSection>
      <FormSection
        title={t('المخزن الافتراضي', 'Default Warehouse')}
        icon="warehouse"
        subtitle={
          !isEdit
            ? t('مطلوب عند الإنشاء — يُستخدم لخصم المخزون عند البيع', 'Required on creation — used to deduct stock on sales')
            : t('يُستخدم لخصم المخزون عند البيع واستلام المشتريات', 'Used for stock deduction on sales and receiving purchases')
        }
      >
        <AppSelect
          label={t('اختر المخزن النشط', 'Select Active Warehouse')}
          value={form.warehouse_id || null}
          options={[{ label: t('— اختر مخزناً —', '— Select warehouse —'), value: '' }, ...warehouseOptions]}
          onChange={(v) => patch({ warehouse_id: v, warehouse_name: v ? '' : form.warehouse_name })}
        />
        {!form.warehouse_id && !isEdit ? (
          <AppInput label={t('أو أدخل اسم مخزن جديد', 'Or enter new warehouse name')} value={form.warehouse_name} onChangeText={(v) => patch({ warehouse_name: v })} />
        ) : null}
      </FormSection>
      <FormSection
        title={t('الخزينة الافتراضية للفرع', 'Default Branch Vault')}
        icon="account-balance-wallet"
        subtitle={
          !isEdit
            ? t('مطلوبة عند الإنشاء — خزينة الفرع للمصروفات والمشتريات', 'Required on creation — branch vault for expenses and purchases')
            : t('خزينة الفرع للمشتريات والمصروفات (مستقلة عن أدراج الكاشير)', 'Branch vault for purchases and expenses (separate from cashier drawers)')
        }
      >
        <SettingsStatusBanner
          title={t('ملاحظة مالية', 'Financial Note')}
          message={t(
            'تُستخدم خزينة الفرع لسداد المشتريات والمصروفات وتسويات الموردين، ولا تغيّر الإعدادات العامة للفروع الأخرى.',
            'The branch vault is used for purchases, expenses, and supplier settlements without affecting other branches.',
          )}
          tone="info"
        />
        <AppSelect
          label={t('اختر الخزينة النشطة', 'Select Active Vault')}
          value={form.vault_id || null}
          options={[{ label: t('— اختر خزينة —', '— Select vault —'), value: '' }, ...vaultOptions]}
          onChange={(v) => patch({ vault_id: v, vault_name: v ? '' : form.vault_name })}
        />
        {!form.vault_id && !isEdit ? (
          <AppInput label={t('أو أدخل اسم خزينة جديدة', 'Or enter new vault name')} value={form.vault_name} onChangeText={(v) => patch({ vault_name: v })} />
        ) : null}
      </FormSection>
      <ConfirmDialog
        visible={deleteConfirm}
        title="حذف الفرع"
        message="هل أنت متأكد من حذف هذا الفرع؟"
        confirmLabel="حذف"
        onConfirm={() => void remove()}
        onCancel={() => setDeleteConfirm(false)}
        loading={busy}
      />
      <ConfirmDialog
        visible={confirmLeaveOpen}
        title="تغييرات غير محفوظة"
        message="لديك تعديلات غير محفوظة على بيانات الفرع. هل تريد المغادرة دون حفظ؟"
        confirmLabel="مغادرة بدون حفظ"
        cancelLabel="البقاء"
        onConfirm={confirmLeave}
        onCancel={cancelLeave}
      />
    </FormScreenLayout>
  );
}
