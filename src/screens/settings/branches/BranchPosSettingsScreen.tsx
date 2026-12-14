import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { branchesManageAPI } from '@/api/branchesManage';
import { FormScreenLayout } from '@/components/layout';
import { FormSection, SwitchRow } from '@/components/forms/FormSection';
import { AppErrorState, AppLoadingState, useToast } from '@/components/feedback';
import { AppButton, AppInput, AppSelect } from '@/components/ui';
import { AppText } from '@/components/ui/AppText';
import {
  SettingsStatusBanner,
  SettingsToggleRow,
  SettingsValueRow,
} from '@/components/settings/SettingsPrimitives';
import { useAuthStore } from '@/store/authStore';
import { usePosStore } from '@/store/posStore';
import { useColors } from '@/hooks/useColors';
import { hasPermission } from '@/utils/permissions';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { money } from '@/utils/format';
import {
  buildBranchSettingsPayload,
  defaultBranchSettingsForm,
  parseBranchSettingsObject,
  type BranchSettingsForm,
} from '@/utils/branchSettings';
import type { BranchManageRow } from '@/types/branches';
import type { SelectOption } from '@/components/ui/AppSelect';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MoreStackParamList } from '@/types/navigation';
import { hapticError, hapticSuccess } from '@/utils/haptics';
import { radius, spacing } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { textStart } from '@/constants/layout';

type Props = NativeStackScreenProps<MoreStackParamList, 'BranchPosSettings'>;

const SERVICE_TYPE_OPTS: SelectOption[] = [
  { label: 'نسبة مئوية (%)', value: 'percentage' },
  { label: 'مبلغ ثابت', value: 'fixed' },
];

const SERVICE_APPLY_OPTS: SelectOption[] = [
  { label: 'طلبات الصالة فقط', value: 'dine_in' },
  { label: 'طلبات التوصيل فقط', value: 'delivery' },
  { label: 'طلبات التيك أواي فقط', value: 'takeaway' },
  { label: 'جميع أنواع الطلبات', value: 'all' },
];

type PaymentKey = keyof BranchSettingsForm['pos_accepted_payment_methods'];

const PAYMENT_METHOD_META: {
  key: PaymentKey;
  label: string;
  description: string;
  requiresAccount: boolean;
}[] = [
  {
    key: 'cash',
    label: 'الدفع النقدي',
    description: 'تحصيل نقدي مباشر داخل درج الكاشير أو خزنة الفرع',
    requiresAccount: true,
  },
  {
    key: 'card',
    label: 'البطاقة البنكية / الشبكة',
    description: 'تسجيل مدفوعات أجهزة الدفع البنكية (POS Terminal) على حساب الفرع',
    requiresAccount: true,
  },
  {
    key: 'electronic_wallet',
    label: 'المحفظة الإلكترونية',
    description: 'تحصيل عبر المحافظ الإلكترونية (مثل فودافون كاش وغيرها)',
    requiresAccount: true,
  },
  {
    key: 'instapay',
    label: 'إنستا باي (InstaPay)',
    description: 'تحويل فوري مرتبط بحساب بنكي مؤهل في هذا الفرع',
    requiresAccount: true,
  },
  {
    key: 'bank_transfer',
    label: 'تحويل بنكي',
    description: 'تحويل مباشر إلى الحساب البنكي المخصص للفرع',
    requiresAccount: true,
  },
  {
    key: 'payment_gateway',
    label: 'بوابة الدفع الإلكتروني',
    description: 'مدفوعات البوابات الإلكترونية المرتبطة بحساب تسوية',
    requiresAccount: true,
  },
  {
    key: 'wallet',
    label: 'محفظة العميل',
    description: 'الخصم من رصيد محفظة العميل المسجلة في النظام',
    requiresAccount: false,
  },
  {
    key: 'credit',
    label: 'البيع الآجل (ذمم العملاء)',
    description: 'تسجيل الفاتورة على حساب العميل للتحصيل لاحقاً',
    requiresAccount: false,
  },
  {
    key: 'layaway',
    label: 'البيع بالتقسيط',
    description: 'جدولة سداد الفاتورة على دفعات مسجلة للعميل',
    requiresAccount: false,
  },
];

export function BranchPosSettingsScreen({ navigation, route }: Props) {
  const branchId = String(route.params?.id ?? '');
  const c = useColors();
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, 'manage_branches') || hasPermission(user, 'access_admin_routes');
  const canViewAccounts = hasPermission(user, ['view_financial_accounts', 'manage_financial_accounts', 'access_admin_routes']);
  const loadCatalog = usePosStore((s) => s.loadCatalog);

  const activeRequestBranchRef = useRef(branchId);
  activeRequestBranchRef.current = branchId;

  const [branchName, setBranchName] = useState('');
  const [settings, setSettings] = useState<BranchSettingsForm>(defaultBranchSettingsForm());
  const [initialJson, setInitialJson] = useState('');
  const [eligibleCounts, setEligibleCounts] = useState<Record<string, number> | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const requestedBranchId = branchId;
    setLoading(true);
    setError(null);
    setValidationError(null);
    try {
      const [res, readinessRes] = await Promise.all([
        branchesManageAPI.get(requestedBranchId),
        branchesManageAPI.posPaymentReadiness(requestedBranchId).catch(() => null),
      ]);
      if (activeRequestBranchRef.current !== requestedBranchId) return;

      const b = extractData<BranchManageRow>(res);
      if (!b) throw new Error('الفرع غير موجود');
      setBranchName(b.name);
      const raw =
        b.settings && typeof b.settings === 'object'
          ? (b.settings as Record<string, unknown>)
          : undefined;
      const parsed = parseBranchSettingsObject(raw);
      setSettings(parsed);
      setInitialJson(JSON.stringify(parsed));

      const readiness = readinessRes
        ? extractData<{ policy_active?: boolean; eligible_account_counts?: Record<string, number> }>(readinessRes)
        : null;
      setEligibleCounts(readiness?.eligible_account_counts ?? null);
    } catch (err) {
      if (activeRequestBranchRef.current !== requestedBranchId) return;
      setError(normalizeApiError(err).message);
    } finally {
      if (activeRequestBranchRef.current === requestedBranchId) {
        setLoading(false);
      }
    }
  }, [branchId]);

  useEffect(() => {
    void load();
  }, [load]);

  const isDirty = useMemo(() => initialJson !== '' && JSON.stringify(settings) !== initialJson, [initialJson, settings]);

  const preview = useMemo(() => {
    const base = 100;
    const taxRate = settings.tax_enabled ? Math.max(0, Math.min(100, Number(settings.tax_rate) || 0)) : 0;
    const svcRaw = settings.service_charge_enabled ? Math.max(0, Number(settings.service_charge_value) || 0) : 0;
    const serviceAmount =
      settings.service_charge_enabled
        ? settings.service_charge_type === 'fixed'
          ? svcRaw
          : Number(((base * svcRaw) / 100).toFixed(2))
        : 0;

    let taxAmount = 0;
    let total = base + serviceAmount;
    if (settings.tax_enabled && taxRate > 0) {
      if (settings.tax_inclusive) {
        taxAmount = Number((base - base / (1 + taxRate / 100)).toFixed(2));
        total = Number((base + serviceAmount).toFixed(2));
      } else {
        taxAmount = Number((((base + serviceAmount) * taxRate) / 100).toFixed(2));
        total = Number((base + serviceAmount + taxAmount).toFixed(2));
      }
    }

    return { base, serviceAmount, taxAmount, total };
  }, [settings]);

  const blockedEnabledMethods = useMemo(() => {
    if (!eligibleCounts) return [];
    return PAYMENT_METHOD_META.filter(
      (m) => m.requiresAccount && settings.pos_accepted_payment_methods[m.key] && Number(eligibleCounts[m.key] ?? 0) === 0,
    );
  }, [eligibleCounts, settings.pos_accepted_payment_methods]);

  const validate = (): string | null => {
    if (settings.tax_enabled) {
      const rate = Number(settings.tax_rate);
      if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
        return 'نسبة الضريبة يجب أن تكون بين 0 و 100%.';
      }
      if (!settings.tax_name.trim()) {
        return 'أدخل اسم الضريبة.';
      }
    }
    if (settings.service_charge_enabled) {
      const svc = Number(settings.service_charge_value);
      if (!Number.isFinite(svc) || svc < 0) {
        return 'قيمة رسوم الخدمة يجب أن تكون رقماً موجباً.';
      }
      if (settings.service_charge_type === 'percentage' && svc > 100) {
        return 'نسبة رسوم الخدمة لا يمكن أن تتجاوز 100%.';
      }
    }
    const maxDiscRaw = settings.max_pos_manual_discount_percent.trim();
    if (maxDiscRaw !== '') {
      const maxDisc = Number(maxDiscRaw);
      if (!Number.isFinite(maxDisc) || maxDisc < 0 || maxDisc > 100) {
        return 'الحد الأقصى للخصم اليدوي يجب أن يكون بين 0 و 100%.';
      }
    }
    const anyPaymentEnabled = Object.values(settings.pos_accepted_payment_methods).some(Boolean);
    if (!anyPaymentEnabled) {
      return 'يجب تفعيل طريقة دفع واحدة على الأقل لنقطة البيع.';
    }
    return null;
  };

  const save = async () => {
    if (!canManage) {
      toast.error('ليس لديك صلاحية تعديل إعدادات الفرع');
      return;
    }
    const errMsg = validate();
    if (errMsg) {
      setValidationError(errMsg);
      toast.error(errMsg);
      void hapticError();
      return;
    }
    setValidationError(null);
    setBusy(true);
    const targetBranchId = branchId;
    try {
      await branchesManageAPI.patchSettings(
        targetBranchId,
        buildBranchSettingsPayload(settings, [
          'tax_enabled',
          'tax_rate',
          'tax_name',
          'tax_inclusive',
          'service_charge_enabled',
          'service_charge_type',
          'service_charge_value',
          'service_charge_apply_to',
          'service_charge_label',
          'allow_pos_discount',
          'max_pos_manual_discount_percent',
          'allow_pos_coupon',
          'pos_accepted_payment_methods',
        ]),
      );
      await loadCatalog({ silent: true });
      setInitialJson(JSON.stringify(settings));
      toast.success('تم حفظ إعدادات المبيعات وطرق الدفع');
      void hapticSuccess();
      navigation.goBack();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setValidationError(msg);
      toast.error(msg);
      void hapticError();
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <FormScreenLayout title="المبيعات والضرائب والدفع" onBack={navigation.goBack}>
        <AppLoadingState message="جاري تحميل إعدادات الفرع…" />
      </FormScreenLayout>
    );
  }

  if (error) {
    return (
      <FormScreenLayout title="المبيعات والضرائب والدفع" onBack={navigation.goBack}>
        <AppErrorState message={error} onRetry={() => void load()} />
      </FormScreenLayout>
    );
  }

  return (
    <FormScreenLayout
      title="المبيعات والضرائب والدفع"
      subtitle={branchName}
      onBack={navigation.goBack}
      onSave={canManage ? () => void save() : undefined}
      saveLoading={busy}
      saveDisabled={busy || !isDirty}
      saveLabel={isDirty ? 'حفظ التغييرات' : 'لا توجد تغييرات'}
    >
      <SettingsStatusBanner
        title="نطاق التطبيق"
        message="التعديلات هنا تسري على الفواتير الجديدة فقط ولا تعيد احتساب الفواتير المكتملة أو تقارير الورديات السابقة."
        tone="info"
      />

      {validationError ? (
        <SettingsStatusBanner title="تحقق من القيم المدخلة" message={validationError} tone="danger" />
      ) : null}

      <FormSection title="الضريبة" icon="percent">
        <SwitchRow
          label="تفعيل الضريبة"
          value={settings.tax_enabled}
          onValueChange={(v) => setSettings((s) => ({ ...s, tax_enabled: v }))}
        />
        {settings.tax_enabled ? (
          <>
            <AppInput
              label="نسبة الضريبة (%)"
              value={settings.tax_rate}
              onChangeText={(t) => setSettings((s) => ({ ...s, tax_rate: t }))}
              keyboardType="decimal-pad"
            />
            <AppInput
              label="اسم الضريبة على الفاتورة"
              value={settings.tax_name}
              onChangeText={(t) => setSettings((s) => ({ ...s, tax_name: t }))}
            />
            <SwitchRow
              label="أسعار الأصناف شاملة الضريبة"
              value={settings.tax_inclusive}
              onValueChange={(v) => setSettings((s) => ({ ...s, tax_inclusive: v }))}
            />
          </>
        ) : null}
      </FormSection>

      <FormSection title="رسوم الخدمة" icon="room-service">
        <SwitchRow
          label="تفعيل رسوم الخدمة"
          value={settings.service_charge_enabled}
          onValueChange={(v) => setSettings((s) => ({ ...s, service_charge_enabled: v }))}
        />
        {settings.service_charge_enabled ? (
          <>
            <AppSelect
              label="طريقة الاحتساب"
              value={settings.service_charge_type}
              options={SERVICE_TYPE_OPTS}
              onChange={(v) =>
                setSettings((s) => ({ ...s, service_charge_type: v as 'percentage' | 'fixed' }))
              }
            />
            <AppInput
              label={settings.service_charge_type === 'percentage' ? 'نسبة الخدمة (%)' : 'قيمة الخدمة الثابتة'}
              value={settings.service_charge_value}
              onChangeText={(t) => setSettings((s) => ({ ...s, service_charge_value: t }))}
              keyboardType="decimal-pad"
            />
            <AppSelect
              label="تطبق على"
              value={settings.service_charge_apply_to}
              options={SERVICE_APPLY_OPTS}
              onChange={(v) =>
                setSettings((s) => ({
                  ...s,
                  service_charge_apply_to: v as BranchSettingsForm['service_charge_apply_to'],
                }))
              }
            />
            <AppInput
              label="تسمية الرسوم على الفاتورة"
              value={settings.service_charge_label}
              onChangeText={(t) => setSettings((s) => ({ ...s, service_charge_label: t }))}
            />
          </>
        ) : null}
      </FormSection>

      {/* Live 100 EGP Order Preview */}
      <View
        style={{
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: c.border,
          backgroundColor: c.surface,
          padding: spacing.md,
          gap: spacing.xs,
        }}
      >
        <AppText style={{ fontFamily: fonts.bold, fontSize: 13.5, color: c.text, ...textStart }}>
          معاينة احتساب طلب بقيمة 100 ج.م
        </AppText>
        <SettingsValueRow label="قيمة الأصناف" value={money(preview.base)} />
        <SettingsValueRow
          label={settings.service_charge_enabled ? settings.service_charge_label || 'رسوم الخدمة' : 'رسوم الخدمة (معطّلة)'}
          value={money(preview.serviceAmount)}
        />
        <SettingsValueRow
          label={
            settings.tax_enabled
              ? `${settings.tax_name || 'الضريبة'} (${settings.tax_inclusive ? 'شاملة' : 'مضافة'})`
              : 'الضريبة (معطّلة)'
          }
          value={money(preview.taxAmount)}
        />
        <SettingsValueRow
          label="الإجمالي المستحق على العميل"
          value={money(preview.total)}
          tone="accent"
          showDivider={false}
        />
      </View>

      <FormSection title="الخصومات والكوبونات" icon="local-offer">
        <SwitchRow
          label="السماح بالخصم اليدوي في نقطة البيع"
          value={settings.allow_pos_discount}
          onValueChange={(v) => setSettings((s) => ({ ...s, allow_pos_discount: v }))}
        />
        {settings.allow_pos_discount ? (
          <AppInput
            label="الحد الأقصى للخصم اليدوي (%) — اتركه فارغاً لعدم التقييد"
            value={settings.max_pos_manual_discount_percent}
            onChangeText={(t) => setSettings((s) => ({ ...s, max_pos_manual_discount_percent: t }))}
            keyboardType="decimal-pad"
            placeholder="مثال: 15 (أو فارغ = بدون حد أقصى)"
          />
        ) : null}
        <SwitchRow
          label="السماح باستخدام كوبونات الخصم"
          value={settings.allow_pos_coupon}
          onValueChange={(v) => setSettings((s) => ({ ...s, allow_pos_coupon: v }))}
        />
      </FormSection>

      <FormSection title="طرق الدفع المقبولة وجاهزية الحسابات" icon="payments">
        {blockedEnabledMethods.length > 0 ? (
          <SettingsStatusBanner
            title="تنبيه جاهزية الحسابات المالية"
            message={`الطرق المفعّلة التالية لا تملك حساباً مالياً مؤهلاً على هذا الفرع ولن تعمل في الكاشير حتى يتم ربط حساب لها: ${blockedEnabledMethods.map((m) => m.label).join('، ')}.`}
            tone="warning"
            actionLabel={canViewAccounts ? 'إدارة الحسابات المالية' : undefined}
            onAction={canViewAccounts ? () => navigation.navigate('FinancialAccounts') : undefined}
          />
        ) : null}

        {PAYMENT_METHOD_META.map((method, idx) => {
          const enabled = settings.pos_accepted_payment_methods[method.key];
          const accountCount = eligibleCounts ? Number(eligibleCounts[method.key] ?? 0) : null;
          let statusLabel: string | undefined;
          let statusTone: 'success' | 'warning' | 'neutral' = 'neutral';

          if (method.requiresAccount && accountCount !== null) {
            if (accountCount > 0) {
              statusLabel = `${accountCount} حساب مؤهل`;
              statusTone = 'success';
            } else if (enabled) {
              statusLabel = 'يتطلب حساباً مالياً';
              statusTone = 'warning';
            } else {
              statusLabel = 'لا يوجد حساب';
              statusTone = 'neutral';
            }
          }

          return (
            <SettingsToggleRow
              key={method.key}
              title={method.label}
              subtitle={method.description}
              value={enabled}
              statusLabel={statusLabel}
              statusTone={statusTone}
              disabled={!canManage}
              showDivider={idx < PAYMENT_METHOD_META.length - 1}
              onValueChange={(v) =>
                setSettings((s) => ({
                  ...s,
                  pos_accepted_payment_methods: {
                    ...s.pos_accepted_payment_methods,
                    [method.key]: v,
                  },
                }))
              }
            />
          );
        })}
      </FormSection>
    </FormScreenLayout>
  );
}
