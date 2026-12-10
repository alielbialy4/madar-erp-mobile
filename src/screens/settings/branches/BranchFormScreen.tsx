import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { branchesManageAPI, type BranchRegisterPlanRow } from '@/api/branchesManage';
import { warehousesAPI } from '@/api/inventory';
import { vaultsAPI } from '@/api/vaults';
import { FormScreenLayout } from '@/components/layout';
import { FormSection } from '@/components/forms';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { AppButton, AppInput, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { hasFeature, hasPermission } from '@/utils/permissions';
import { extractArray, extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { useColors } from '@/hooks/useColors';
import { hapticError, hapticSuccess } from '@/utils/haptics';
import { flexRow, textStart } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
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

const REGISTER_MODE_OPTS: SelectOption[] = [
  { label: 'أدراج متعددة (جهاز ودرج لكل كاشير)', value: 'multi_register' },
  { label: 'درج مشترك للفرع (الوضع التقليدي)', value: 'legacy_shared_drawer' },
];

const defaultRegisterPlan = (count = 1): BranchRegisterPlanRow[] =>
  Array.from({ length: count }, (_, idx) => {
    const n = idx + 1;
    return {
      code: `R${n}`,
      name: `جهاز كاشير ${n}`,
      drawer_name: `درج كاشير ${n}`,
    };
  });

type FormState = {
  name: string;
  code: string;
  location: string;
  address: string;
  contact_phone: string;
  contact_email: string;
  status: 'active' | 'inactive';
  is_main: boolean;
  warehouse_id: string;
  vault_id: string;
  warehouse_name: string;
  vault_name: string;
  register_mode: 'multi_register' | 'legacy_shared_drawer';
  registers: BranchRegisterPlanRow[];
};

const emptyForm = (allowMulti = false): FormState => ({
  name: '',
  code: '',
  location: '',
  address: '',
  contact_phone: '',
  contact_email: '',
  status: 'active',
  is_main: false,
  warehouse_id: '',
  vault_id: '',
  warehouse_name: '',
  vault_name: '',
  register_mode: allowMulti ? 'multi_register' : 'legacy_shared_drawer',
  registers: defaultRegisterPlan(1),
});

export function BranchFormScreen({ route, navigation }: { route: any; navigation: any }) {
  const c = useColors();
  const toast = useToast();
  const id = route.params?.id as string | undefined;
  const isEdit = Boolean(id);
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, 'manage_branches');
  const multiRegisterAllowed = hasFeature(user, 'multi_register');
  const loadBranches = useBranchStore((s) => s.loadBranches);

  const [form, setForm] = useState<FormState>(() => emptyForm(multiRegisterAllowed));
  const [warehouseOptions, setWarehouseOptions] = useState<SelectOption[]>([]);
  const [vaultOptions, setVaultOptions] = useState<SelectOption[]>([]);
  const [loading, setLoading] = useState(isEdit);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState(false);

  const loadOptions = useCallback(async () => {
    try {
      const [whRes, vaultRes] = await Promise.all([
        warehousesAPI.list({ status: 'active', per_page: 200 } as never),
        vaultsAPI.list({ active_only: false, per_page: 200 } as never),
      ]);
      const warehouses = extractArray<{
        id: string;
        name: string;
        branch_id?: string | null;
        branch?: { id?: string | null; name?: string } | null;
      }>(whRes);
      const filteredWh = warehouses.filter((w) => {
        const ownerId = w.branch_id ?? w.branch?.id ?? null;
        return !ownerId || (id && String(ownerId) === String(id));
      });
      setWarehouseOptions(
        filteredWh.map((w) => ({
          label: `${w.name}${w.branch?.name ? ` (${w.branch.name})` : ''}`,
          value: String(w.id),
        })),
      );
      const vaults = extractArray<{
        id: string;
        name: string;
        branch_id?: string | null;
        branch?: { id?: string | null; name?: string } | null;
      }>(vaultRes);
      const filteredVaults = vaults.filter((v) => {
        const ownerId = v.branch_id ?? v.branch?.id ?? null;
        return !ownerId || (id && String(ownerId) === String(id));
      });
      setVaultOptions(
        filteredVaults.map((v) => ({
          label: `${v.name}${v.branch?.name ? ` (${v.branch.name})` : ''}`,
          value: String(v.id),
        })),
      );
    } catch {
      setWarehouseOptions([]);
      setVaultOptions([]);
    }
  }, [id]);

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
        setForm({
          name: b.name,
          code: b.code,
          location: b.location ?? '',
          address: b.address ?? '',
          contact_phone: b.contact_info?.phone ?? b.phone ?? '',
          contact_email: b.contact_info?.email ?? b.email ?? '',
          status: b.status === 'inactive' ? 'inactive' : 'active',
          is_main: Boolean(b.is_main),
          warehouse_id: String(b.warehouse_id ?? b.default_warehouse_id ?? b.default_warehouse?.id ?? ''),
          vault_id: String(b.vault_id ?? b.default_vault_id ?? b.default_vault?.id ?? ''),
          warehouse_name: '',
          vault_name: '',
          register_mode: b.register_mode === 'multi_register' ? 'multi_register' : 'legacy_shared_drawer',
          registers: defaultRegisterPlan(1),
        });
      })
      .catch((err) => setError(normalizeApiError(err).message))
      .finally(() => setLoading(false));
  }, [id]);

  const patch = (partial: Partial<FormState>) => setForm((f) => ({ ...f, ...partial }));

  const save = async () => {
    if (!canManage) {
      setError('ليس لديك صلاحية إدارة الفروع');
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
    if (isEdit && (!form.warehouse_id || !form.vault_id)) {
      setError('يجب تحديد المخزن الافتراضي والخزينة الافتراضية للفرع');
      return;
    }
    if (!isEdit && form.register_mode === 'multi_register') {
      if (
        form.registers.length === 0 ||
        form.registers.some((r) => !r.code.trim() || !r.name.trim() || !r.drawer_name.trim())
      ) {
        setError('أكمل الكود واسم الجهاز واسم الدرج النقدي لكل جهاز كاشير');
        return;
      }
    }

    setBusy(true);
    setError(null);
    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      code: form.code.trim(),
      location: form.location.trim() || null,
      address: form.address.trim() || null,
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
      const effectiveMode = multiRegisterAllowed ? form.register_mode : 'legacy_shared_drawer';
      payload.register_mode = effectiveMode;
      if (effectiveMode === 'multi_register') {
        payload.registers = form.registers.map((r) => ({
          code: r.code.trim(),
          name: r.name.trim(),
          drawer_name: r.drawer_name.trim(),
        }));
      }
    }

    try {
      if (isEdit && id) {
        await branchesManageAPI.update(id, payload);
      } else {
        await branchesManageAPI.create(payload);
      }
      await loadBranches();
      toast.success(isEdit ? 'تم تحديث الفرع' : 'تم إنشاء الفرع');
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
      <FormScreenLayout title="فرع" onBack={navigation.goBack}>
        <Text>ليس لديك صلاحية إدارة الفروع.</Text>
      </FormScreenLayout>
    );
  }

  return (
    <FormScreenLayout
      title={isEdit ? 'تعديل فرع' : 'فرع جديد'}
      onBack={navigation.goBack}
      onSave={() => void save()}
      saveLoading={busy}
      onDelete={isEdit && id ? () => setDeleteConfirm(true) : undefined}
    >
      {loading ? <Text>جاري التحميل…</Text> : null}
      <FormSection title="بيانات الفرع" icon="store">
        {error ? <Text style={{ color: c.danger }}>{error}</Text> : null}
        <AppInput label="اسم الفرع *" value={form.name} onChangeText={(t) => patch({ name: t })} />
        <AppInput label="كود الفرع *" value={form.code} onChangeText={(t) => patch({ code: t })} editable={!isEdit} />
        <AppInput label="الموقع" value={form.location} onChangeText={(t) => patch({ location: t })} />
        <AppInput label="العنوان التفصيلي" value={form.address} onChangeText={(t) => patch({ address: t })} multiline />
        <AppInput label="هاتف التواصل" value={form.contact_phone} onChangeText={(t) => patch({ contact_phone: t })} keyboardType="phone-pad" />
        <AppInput label="بريد التواصل" value={form.contact_email} onChangeText={(t) => patch({ contact_email: t })} keyboardType="email-address" autoCapitalize="none" />
        <AppSelect label="الحالة" value={form.status} options={STATUS_OPTS} onChange={(v) => patch({ status: v as 'active' | 'inactive' })} />
        <AppSelect label="فرع رئيسي" value={form.is_main ? '1' : '0'} options={MAIN_OPTS} onChange={(v) => patch({ is_main: v === '1' })} />
      </FormSection>
      <FormSection title="المخزن الافتراضي" icon="warehouse" subtitle={isEdit ? 'مطلوب' : 'مطلوب عند الإنشاء'}>
        <AppSelect
          label={isEdit ? 'المخزن الافتراضي *' : 'اختر مخزن'}
          value={form.warehouse_id || null}
          options={[...(isEdit ? [] : [{ label: '— إنشاء مخزن جديد —', value: '' }]), ...warehouseOptions]}
          onChange={(v) => patch({ warehouse_id: v, warehouse_name: v ? '' : form.warehouse_name })}
        />
        {!form.warehouse_id && !isEdit ? (
          <AppInput label="اسم مخزن جديد *" value={form.warehouse_name} onChangeText={(t) => patch({ warehouse_name: t })} />
        ) : null}
      </FormSection>
      <FormSection title="الخزينة الافتراضية" icon="account-balance-wallet" subtitle={isEdit ? 'مطلوب' : 'مطلوب عند الإنشاء'}>
        <AppSelect
          label={isEdit ? 'الخزينة الافتراضية *' : 'اختر خزينة'}
          value={form.vault_id || null}
          options={[...(isEdit ? [] : [{ label: '— إنشاء خزينة جديدة —', value: '' }]), ...vaultOptions]}
          onChange={(v) => patch({ vault_id: v, vault_name: v ? '' : form.vault_name })}
        />
        {!form.vault_id && !isEdit ? (
          <AppInput label="اسم خزينة جديدة *" value={form.vault_name} onChangeText={(t) => patch({ vault_name: t })} />
        ) : null}
      </FormSection>
      {!isEdit && multiRegisterAllowed ? (
        <FormSection title="وضع أجهزة الكاشير والأدراج" icon="point-of-sale" subtitle="إعداد هيكل الكاشير عند الإنشاء">
          <AppSelect
            label="وضع التشغيل"
            value={form.register_mode}
            options={REGISTER_MODE_OPTS}
            onChange={(v) =>
              patch({
                register_mode: v === 'legacy_shared_drawer' ? 'legacy_shared_drawer' : 'multi_register',
              })
            }
          />
          {form.register_mode === 'multi_register' ? (
            <View style={{ gap: spacing.sm }}>
              {form.registers.map((reg, idx) => (
                <View key={idx} style={{ gap: spacing.xs }}>
                  <Text style={{ ...textStart, color: c.textMuted }}>{`جهاز #${idx + 1}`}</Text>
                  <View style={{ ...flexRow, gap: spacing.xs }}>
                    <View style={{ flex: 1 }}>
                      <AppInput
                        label="الكود *"
                        value={reg.code}
                        onChangeText={(v) =>
                          patch({
                            registers: form.registers.map((r, i) => (i === idx ? { ...r, code: v } : r)),
                          })
                        }
                      />
                    </View>
                    <View style={{ flex: 2 }}>
                      <AppInput
                        label="اسم الجهاز *"
                        value={reg.name}
                        onChangeText={(v) =>
                          patch({
                            registers: form.registers.map((r, i) => (i === idx ? { ...r, name: v } : r)),
                          })
                        }
                      />
                    </View>
                  </View>
                  <AppInput
                    label="اسم الدرج النقدي *"
                    value={reg.drawer_name}
                    onChangeText={(v) =>
                      patch({
                        registers: form.registers.map((r, i) => (i === idx ? { ...r, drawer_name: v } : r)),
                      })
                    }
                  />
                </View>
              ))}
              <View style={{ ...flexRow, gap: spacing.xs }}>
                <AppButton
                  title="+ إضافة جهاز"
                  variant="outline"
                  size="sm"
                  onPress={() => {
                    const n = form.registers.length + 1;
                    patch({
                      registers: [
                        ...form.registers,
                        { code: `R${n}`, name: `جهاز كاشير ${n}`, drawer_name: `درج كاشير ${n}` },
                      ],
                    });
                  }}
                />
                {form.registers.length > 1 ? (
                  <AppButton
                    title="إزالة آخر جهاز"
                    variant="ghost"
                    size="sm"
                    onPress={() => patch({ registers: form.registers.slice(0, -1) })}
                  />
                ) : null}
              </View>
            </View>
          ) : null}
        </FormSection>
      ) : null}
      <ConfirmDialog
        visible={deleteConfirm}
        title="حذف الفرع"
        message="هل أنت متأكد من حذف هذا الفرع؟"
        confirmLabel="حذف"
        onConfirm={() => void remove()}
        onCancel={() => setDeleteConfirm(false)}
        loading={busy}
      />
    </FormScreenLayout>
  );
}
