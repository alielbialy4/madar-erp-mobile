import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { branchesManageAPI } from '@/api/branchesManage';
import { FormScreenLayout } from '@/components/layout';
import { FormSection, SwitchRow } from '@/components/forms/FormSection';
import { AppErrorState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { AppButton, AppInput, AppSegmentedControl, AppSelect } from '@/components/ui';
import { AppText } from '@/components/ui/AppText';
import {
  SettingsStatusBanner,
  SettingsToggleRow,
  SettingsValueRow,
} from '@/components/settings/SettingsPrimitives';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { useBranchSettingsLocale } from '@/utils/branchSettingsCopy';
import { computePosCheckoutTotals, type PosOrderType } from '@/utils/posTotals';
import { emitDomainInvalidation } from '@/services/cache/domainInvalidation';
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

type PaymentMethodMeta = {
  key: PaymentKey;
  labelAr: string;
  labelEn: string;
  descAr: string;
  descEn: string;
  requiresAccount: boolean;
};

const PAYMENT_METHOD_META: PaymentMethodMeta[] = [
  {
    key: 'cash',
    labelAr: 'الدفع النقدي',
    labelEn: 'Cash',
    descAr: 'تحصيل نقدي مباشر داخل درج الكاشير أو خزنة الفرع',
    descEn: 'Direct cash collection in cashier drawer or branch vault',
    requiresAccount: true,
  },
  {
    key: 'card',
    labelAr: 'البطاقة البنكية / الشبكة',
    labelEn: 'Bank Card / POS Terminal',
    descAr: 'تسجيل مدفوعات أجهزة الدفع البنكية (POS Terminal) على حساب الفرع',
    descEn: 'Record POS card terminal payments to a branch settlement account',
    requiresAccount: true,
  },
  {
    key: 'electronic_wallet',
    labelAr: 'المحفظة الإلكترونية',
    labelEn: 'Electronic Wallet',
    descAr: 'تحصيل عبر المحافظ الإلكترونية (مثل فودافون كاش وغيرها)',
    descEn: 'Collect via mobile e-wallets (e.g. Vodafone Cash)',
    requiresAccount: true,
  },
  {
    key: 'instapay',
    labelAr: 'إنستا باي (InstaPay)',
    labelEn: 'InstaPay',
    descAr: 'تحويل فوري مرتبط بحساب بنكي مؤهل في هذا الفرع',
    descEn: 'Instant transfer linked to an eligible branch bank account',
    requiresAccount: true,
  },
  {
    key: 'bank_transfer',
    labelAr: 'تحويل بنكي',
    labelEn: 'Bank Transfer',
    descAr: 'تحويل مباشر إلى الحساب البنكي المخصص للفرع',
    descEn: 'Direct bank transfer to the branch bank account',
    requiresAccount: true,
  },
  {
    key: 'payment_gateway',
    labelAr: 'بوابة الدفع الإلكتروني',
    labelEn: 'Payment Gateway',
    descAr: 'مدفوعات البوابات الإلكترونية المرتبطة بحساب تسوية',
    descEn: 'Online gateway payments linked to a settlement account',
    requiresAccount: true,
  },
  {
    key: 'wallet',
    labelAr: 'محفظة العميل',
    labelEn: 'Customer Wallet',
    descAr: 'الخصم من رصيد محفظة العميل المسجلة في النظام',
    descEn: 'Deduct from the customer’s stored wallet balance',
    requiresAccount: false,
  },
  {
    key: 'credit',
    labelAr: 'البيع الآجل (ذمم العملاء)',
    labelEn: 'Credit Sale (Receivables)',
    descAr: 'تسجيل الفاتورة على حساب العميل للتحصيل لاحقاً',
    descEn: 'Post invoice to customer receivables for later collection',
    requiresAccount: false,
  },
  {
    key: 'layaway',
    labelAr: 'البيع بالتقسيط',
    labelEn: 'Installments / Layaway',
    descAr: 'جدولة سداد الفاتورة على دفعات مسجلة للعميل',
    descEn: 'Schedule invoice settlement across customer installments',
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

  const { t, isEn } = useBranchSettingsLocale();
  const serviceTypeOpts: SelectOption[] = useMemo(
    () => [
      { label: t('نسبة مئوية (%)', 'Percentage (%)'), value: 'percentage' },
      { label: t('مبلغ ثابت', 'Fixed amount'), value: 'fixed' },
    ],
    [t],
  );
  const serviceApplyOpts: SelectOption[] = useMemo(
    () => [
      { label: t('طلبات الصالة فقط', 'Dine-in orders only'), value: 'dine_in' },
      { label: t('طلبات التوصيل فقط', 'Delivery orders only'), value: 'delivery' },
      { label: t('طلبات التيك أواي فقط', 'Takeaway orders only'), value: 'takeaway' },
      { label: t('جميع أنواع الطلبات', 'All order types'), value: 'all' },
    ],
    [t],
  );
  const [branchName, setBranchName] = useState('');
  const [settings, setSettings] = useState<BranchSettingsForm>(defaultBranchSettingsForm());
  const [initialJson, setInitialJson] = useState('');
  const [eligibleCounts, setEligibleCounts] = useState<Record<string, number> | null>(null);
  const [previewOrderType, setPreviewOrderType] = useState<PosOrderType>('dine_in');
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
  const { confirmLeaveOpen, confirmLeave, cancelLeave, allowNextNavigation } = useUnsavedChangesGuard(
    navigation,
    isDirty && !busy,
  );

  const preview = useMemo(() => {
    const base = 100;
    const rawSettings: Record<string, unknown> = {
      tax_enabled: settings.tax_enabled,
      tax_rate: Number(settings.tax_rate) || 0,
      tax_name: settings.tax_name,
      tax_inclusive: settings.tax_inclusive,
      service_charge_enabled: settings.service_charge_enabled,
      service_charge_type: settings.service_charge_type,
      service_charge_value: Number(settings.service_charge_value) || 0,
      service_charge_apply_to: settings.service_charge_apply_to,
      service_charge_label: settings.service_charge_label,
      allow_pos_discount: settings.allow_pos_discount,
      allow_pos_coupon: settings.allow_pos_coupon,
    };
    const calc = computePosCheckoutTotals({
      lines: [
        {
          product_id: 0,
          product_name: 'Preview',
          unit_price: base,
          quantity: 1,
          discount: 0,
          selected_options: [],
        },
      ],
      products: [],
      settings: rawSettings,
      branchId,
      orderType: previewOrderType,
    });

    return {
      base,
      serviceAmount: calc.serviceCharge,
      taxAmount: calc.tax,
      total: calc.total,
    };
  }, [branchId, previewOrderType, settings]);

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
        return t('أدخل اسم الضريبة.', 'Enter a tax name.');
      }
    }
    if (settings.service_charge_enabled) {
      const svc = Number(settings.service_charge_value);
      if (!Number.isFinite(svc) || svc < 0) {
        return t('قيمة رسوم الخدمة يجب أن تكون رقماً موجباً.', 'Service charge must be a non-negative number.');
      }
      if (settings.service_charge_type === 'percentage' && svc > 100) {
        return t('نسبة رسوم الخدمة لا يمكن أن تتجاوز 100%.', 'Service charge percentage cannot exceed 100%.');
      }
    }
    const maxDiscRaw = settings.max_pos_manual_discount_percent.trim();
    if (maxDiscRaw !== '') {
      const maxDisc = Number(maxDiscRaw);
      if (!Number.isFinite(maxDisc) || maxDisc < 0 || maxDisc > 100) {
        return t('الحد الأقصى للخصم اليدوي يجب أن يكون بين 0 و 100%.', 'Maximum manual discount must be between 0% and 100%.');
      }
    }
    const anyPaymentEnabled = Object.values(settings.pos_accepted_payment_methods).some(Boolean);
    if (!anyPaymentEnabled) {
      return t('يجب تفعيل طريقة دفع واحدة على الأقل لنقطة البيع.', 'At least one POS payment method must remain enabled.');
    }
    return null;
  };

  const save = async () => {
    if (!canManage) {
      toast.error(t('ليس لديك صلاحية تعديل إعدادات الفرع', 'You do not have permission to edit branch settings'));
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
      emitDomainInvalidation('branches', 'sales');
      await loadCatalog({ silent: true });
      setInitialJson(JSON.stringify(settings));
      allowNextNavigation();
      toast.success(t('تم حفظ إعدادات المبيعات وطرق الدفع', 'Sales and payment settings saved'));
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
      <FormScreenLayout title={t('المبيعات والضرائب والدفع', 'Sales, Taxes & Payments')} onBack={navigation.goBack}>
        <AppLoadingState message={t('جاري تحميل إعدادات الفرع…', 'Loading branch settings…')} />
      </FormScreenLayout>
    );
  }

  if (error) {
    return (
      <FormScreenLayout title={t('المبيعات والضرائب والدفع', 'Sales, Taxes & Payments')} onBack={navigation.goBack}>
        <AppErrorState message={error} onRetry={() => void load()} />
      </FormScreenLayout>
    );
  }

  return (
    <FormScreenLayout
      title={t('المبيعات والضرائب والدفع', 'Sales, Taxes & Payments')}
      subtitle={branchName}
      onBack={navigation.goBack}
      onSave={canManage ? () => void save() : undefined}
      saveLoading={busy}
      saveDisabled={busy || !isDirty}
      saveLabel={isDirty ? t('حفظ التغييرات', 'Save changes') : t('لا توجد تغييرات', 'No changes')}
    >
      <SettingsStatusBanner
        title={t('نطاق التطبيق', 'Scope of Changes')}
        message={t(
          'التعديلات هنا تسري على الفواتير الجديدة فقط ولا تعيد احتساب الفواتير المكتملة أو تقارير الورديات السابقة.',
          'Changes here apply to future invoices only and never recalculate completed invoices or past shift reports.',
        )}
        tone="info"
      />

      {validationError ? (
        <SettingsStatusBanner title={t('تحقق من القيم المدخلة', 'Check Entered Values')} message={validationError} tone="danger" />
      ) : null}

      <FormSection title={t('الضريبة', 'Tax')} icon="percent">
        <SwitchRow
          label={t('تفعيل الضريبة', 'Enable Tax')}
          value={settings.tax_enabled}
          onValueChange={(v) => setSettings((s) => ({ ...s, tax_enabled: v }))}
        />
        {settings.tax_enabled ? (
          <>
            <AppInput
              label={t('نسبة الضريبة (%)', 'Tax Rate (%)')}
              value={settings.tax_rate}
              onChangeText={(v) => setSettings((s) => ({ ...s, tax_rate: v }))}
              keyboardType="decimal-pad"
            />
            <AppInput
              label={t('اسم الضريبة على الفاتورة', 'Tax Label on Receipt')}
              value={settings.tax_name}
              onChangeText={(v) => setSettings((s) => ({ ...s, tax_name: v }))}
            />
            <SwitchRow
              label={t('الأسعار شاملة الضريبة', 'Tax-inclusive prices')}
              value={settings.tax_inclusive}
              onValueChange={(v) => setSettings((s) => ({ ...s, tax_inclusive: v }))}
            />
          </>
        ) : null}
      </FormSection>

      <FormSection title={t('رسوم الخدمة', 'Service Charge')} icon="room-service">
        <SwitchRow
          label={t('تفعيل رسوم الخدمة', 'Enable Service Charge')}
          value={settings.service_charge_enabled}
          onValueChange={(v) => setSettings((s) => ({ ...s, service_charge_enabled: v }))}
        />
        {settings.service_charge_enabled ? (
          <>
            <AppSelect
              label={t('طريقة الاحتساب', 'Calculation Type')}
              value={settings.service_charge_type}
              options={serviceTypeOpts}
              onChange={(v) =>
                setSettings((s) => ({ ...s, service_charge_type: v as 'percentage' | 'fixed' }))
              }
            />
            <AppInput
              label={
                settings.service_charge_type === 'percentage'
                  ? t('نسبة الخدمة (%)', 'Service Charge (%)')
                  : t('قيمة الخدمة الثابتة', 'Fixed Service Charge Amount')
              }
              value={settings.service_charge_value}
              onChangeText={(v) => setSettings((s) => ({ ...s, service_charge_value: v }))}
              keyboardType="decimal-pad"
            />
            <AppSelect
              label={t('تطبق على', 'Applies To')}
              value={settings.service_charge_apply_to}
              options={serviceApplyOpts}
              onChange={(v) =>
                setSettings((s) => ({
                  ...s,
                  service_charge_apply_to: v as BranchSettingsForm['service_charge_apply_to'],
                }))
              }
            />
            <AppInput
              label={t('تسمية الرسوم على الفاتورة', 'Service Label on Receipt')}
              value={settings.service_charge_label}
              onChangeText={(v) => setSettings((s) => ({ ...s, service_charge_label: v }))}
            />
          </>
        ) : null}
      </FormSection>

      {/* Live 100 EGP Order Preview (using authoritative computePosCheckoutTotals) */}
      <View
        style={{
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: c.border,
          backgroundColor: c.surface,
          padding: spacing.md,
          gap: spacing.xs + 2,
        }}
      >
        <AppText style={{ fontFamily: fonts.bold, fontSize: 13.5, color: c.text, ...textStart }}>
          {t('معاينة احتساب طلب بقيمة 100 ج.م', '100 EGP Order Calculation Preview')}
        </AppText>
        <AppSegmentedControl
          value={previewOrderType}
          onChange={(v) => setPreviewOrderType(v as PosOrderType)}
          options={[
            { label: t('صالة', 'Dine-in'), value: 'dine_in' },
            { label: t('تيك أواي', 'Takeaway'), value: 'takeaway' },
            { label: t('توصيل', 'Delivery'), value: 'delivery' },
          ]}
        />
        <SettingsValueRow label={t('قيمة الأصناف', 'Subtotal')} value={money(preview.base)} />
        <SettingsValueRow
          label={
            settings.service_charge_enabled
              ? settings.service_charge_label || t('رسوم الخدمة', 'Service charge')
              : t('رسوم الخدمة (معطّلة)', 'Service charge (disabled)')
          }
          value={money(preview.serviceAmount)}
        />
        <SettingsValueRow
          label={
            settings.tax_enabled
              ? `${settings.tax_name || t('الضريبة', 'Tax')} (${settings.tax_rate || '0'}%)`
              : t('الضريبة (معطّلة)', 'Tax (disabled)')
          }
          value={money(preview.taxAmount)}
        />
        <SettingsValueRow
          label={t('الإجمالي المستحق على العميل', 'Final customer total')}
          value={money(preview.total)}
          tone="accent"
          showDivider={false}
        />
      </View>

      <FormSection title={t('الخصومات والكوبونات', 'Discounts & Coupons')} icon="local-offer">
        <SwitchRow
          label={t('السماح بالخصم اليدوي في نقطة البيع', 'Allow Manual POS Discount')}
          value={settings.allow_pos_discount}
          onValueChange={(v) => setSettings((s) => ({ ...s, allow_pos_discount: v }))}
        />
        {settings.allow_pos_discount ? (
          <AppInput
            label={t('الحد الأقصى للخصم اليدوي (%) — اتركه فارغاً لعدم التقييد', 'Max Manual Discount (%) — leave blank for unlimited')}
            value={settings.max_pos_manual_discount_percent}
            onChangeText={(v) => setSettings((s) => ({ ...s, max_pos_manual_discount_percent: v }))}
            keyboardType="decimal-pad"
            placeholder={t('مثال: 15 (أو فارغ = بدون حد أقصى)', 'e.g. 15 (or empty = unlimited)')}
          />
        ) : null}
        <SwitchRow
          label={t('السماح باستخدام كوبونات الخصم', 'Allow Discount Coupons')}
          value={settings.allow_pos_coupon}
          onValueChange={(v) => setSettings((s) => ({ ...s, allow_pos_coupon: v }))}
        />
      </FormSection>

      <FormSection title={t('طرق الدفع المقبولة وجاهزية الحسابات', 'Accepted Payments & Account Readiness')} icon="payments">
        {blockedEnabledMethods.length > 0 ? (
          <SettingsStatusBanner
            title={t('تنبيه جاهزية الحسابات المالية', 'Financial Account Readiness Alert')}
            message={t(
              `الطرق المفعّلة التالية لا تملك حساباً مالياً مؤهلاً على هذا الفرع ولن تعمل في الكاشير حتى يتم ربط حساب لها: ${blockedEnabledMethods.map((m) => m.labelAr).join('، ')}.`,
              `The following enabled methods lack an eligible financial account on this branch and cannot be used at checkout until linked: ${blockedEnabledMethods.map((m) => m.labelEn).join(', ')}.`,
            )}
            tone="warning"
            actionLabel={canViewAccounts ? t('إدارة الحسابات المالية', 'Manage Financial Accounts') : undefined}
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
              statusLabel = t(`${accountCount} حساب مؤهل`, `${accountCount} eligible`);
              statusTone = 'success';
            } else if (enabled) {
              statusLabel = t('يتطلب حساباً مالياً', 'Needs account');
              statusTone = 'warning';
            } else {
              statusLabel = t('لا يوجد حساب', 'No account');
              statusTone = 'neutral';
            }
          }

          return (
            <SettingsToggleRow
              key={method.key}
              title={isEn ? method.labelEn : method.labelAr}
              subtitle={isEn ? method.descEn : method.descAr}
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

      <ConfirmDialog
        visible={confirmLeaveOpen}
        title={t('تغييرات غير محفوظة', 'Unsaved changes')}
        message={t(
          'لديك تعديلات غير محفوظة على إعدادات المبيعات. هل تريد المغادرة دون حفظ؟',
          'You have unsaved changes. Leave without saving?',
        )}
        confirmLabel={t('مغادرة بدون حفظ', 'Discard & leave')}
        cancelLabel={t('البقاء', 'Stay')}
        onConfirm={confirmLeave}
        onCancel={cancelLeave}
      />
    </FormScreenLayout>
  );
}
