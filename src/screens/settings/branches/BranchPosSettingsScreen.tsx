import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { branchesManageAPI, type PosPaymentReadiness } from '@/api/branchesManage';
import { FormScreenLayout } from '@/components/layout';
import { FormSection, SwitchRow } from '@/components/forms/FormSection';
import { AppBanner, AppErrorState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { AppBadge, AppButton, AppInput, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { useAuthStore } from '@/store/authStore';
import { usePosStore } from '@/store/posStore';
import { useColors } from '@/hooks/useColors';
import { hasPermission } from '@/utils/permissions';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import {
  buildBranchSettingsPayload,
  DEFAULT_ACCEPTED_PAYMENT_METHODS,
  defaultBranchSettingsForm,
  parseAcceptedPaymentMethods,
  parseBranchSettingsObject,
  type AcceptedPaymentMethods,
  type BranchSettingsForm,
} from '@/utils/branchSettings';
import type { BranchManageRow } from '@/types/branches';
import type { SelectOption } from '@/components/ui/AppSelect';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MoreStackParamList } from '@/types/navigation';
import { hapticError, hapticSuccess } from '@/utils/haptics';
import { flexRow, textStart } from '@/constants/layout';
import { spacing } from '@/constants/spacing';

type Props = NativeStackScreenProps<MoreStackParamList, 'BranchPosSettings'>;

const CURRENCY_OPTIONS: SelectOption[] = [
  { label: 'جنيه مصري (EGP)', value: 'EGP' },
  { label: 'ريال سعودي (SAR)', value: 'SAR' },
  { label: 'درهم إماراتي (AED)', value: 'AED' },
  { label: 'دينار كويتي (KWD)', value: 'KWD' },
  { label: 'ريال قطري (QAR)', value: 'QAR' },
  { label: 'دولار أمريكي (USD)', value: 'USD' },
  { label: 'يورو (EUR)', value: 'EUR' },
];

const SERVICE_TYPE_OPTS: SelectOption[] = [
  { label: 'نسبة مئوية', value: 'percentage' },
  { label: 'مبلغ ثابت', value: 'fixed' },
];

const SERVICE_APPLY_OPTS: SelectOption[] = [
  { label: 'صالة', value: 'dine_in' },
  { label: 'توصيل', value: 'delivery' },
  { label: 'تيك أواي', value: 'takeaway' },
  { label: 'الكل', value: 'all' },
];

const PAYMENT_METHODS_LIST = [
  { key: 'cash', label: 'نقدي', accountGated: true },
  { key: 'card', label: 'بطاقة بنكية', accountGated: true },
  { key: 'electronic_wallet', label: 'محفظة إلكترونية', accountGated: true },
  { key: 'instapay', label: 'إنستا باي', accountGated: true },
  { key: 'bank_transfer', label: 'تحويل بنكي', accountGated: true },
  { key: 'payment_gateway', label: 'بوابة دفع إلكتروني', accountGated: true },
  { key: 'wallet', label: 'رصيد محفظة العميل', accountGated: false },
  { key: 'credit', label: 'آجل (على حساب العميل)', accountGated: false },
  { key: 'layaway', label: 'تقسيط', accountGated: false },
] as const;

export function BranchPosSettingsScreen({ navigation, route }: Props) {
  const branchId = String(route.params?.id ?? '');
  const c = useColors();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const isWide = width >= 700;
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, 'manage_branches');
  const loadCatalog = usePosStore((s) => s.loadCatalog);

  const [branchName, setBranchName] = useState('');
  const [settings, setSettings] = useState<BranchSettingsForm>(defaultBranchSettingsForm());
  const [unlimitedDiscount, setUnlimitedDiscount] = useState(true);
  const [paymentReadiness, setPaymentReadiness] = useState<PosPaymentReadiness | null>(null);
  const [paymentPolicyExplicit, setPaymentPolicyExplicit] = useState(false);
  const [acceptedMethods, setAcceptedMethods] = useState<AcceptedPaymentMethods>({
    ...DEFAULT_ACCEPTED_PAYMENT_METHODS,
  });
  const [paymentDirty, setPaymentDirty] = useState(false);
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [confirmPolicyOpen, setConfirmPolicyOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, readinessRes] = await Promise.all([
        branchesManageAPI.get(branchId),
        branchesManageAPI.posPaymentReadiness(branchId).catch(() => null),
      ]);
      const b = extractData<BranchManageRow>(res);
      if (!b) throw new Error('الفرع غير موجود');
      setBranchName(b.name);
      const raw =
        b.settings && typeof b.settings === 'object' && !Array.isArray(b.settings)
          ? (b.settings as Record<string, unknown>)
          : undefined;
      const readiness = readinessRes ? extractData<PosPaymentReadiness>(readinessRes) ?? null : null;
      setPaymentReadiness(readiness);

      const hasExplicitPolicy = Boolean(
        raw && Object.prototype.hasOwnProperty.call(raw, 'pos_accepted_payment_methods'),
      );
      setPaymentPolicyExplicit(hasExplicitPolicy);
      const seededMethods: AcceptedPaymentMethods = hasExplicitPolicy
        ? parseAcceptedPaymentMethods(raw?.pos_accepted_payment_methods)
        : {
            ...DEFAULT_ACCEPTED_PAYMENT_METHODS,
            cash: (readiness?.eligible_account_counts?.cash ?? 0) > 0,
            card: (readiness?.eligible_account_counts?.card ?? 0) > 0,
            electronic_wallet: (readiness?.eligible_account_counts?.electronic_wallet ?? 0) > 0,
            instapay: (readiness?.eligible_account_counts?.instapay ?? 0) > 0,
            bank_transfer: (readiness?.eligible_account_counts?.bank_transfer ?? 0) > 0,
            payment_gateway: (readiness?.eligible_account_counts?.payment_gateway ?? 0) > 0,
          };
      setAcceptedMethods(seededMethods);
      setPaymentDirty(false);

      const parsed = parseBranchSettingsObject(raw);
      setSettings(parsed);
      setUnlimitedDiscount(parsed.max_pos_manual_discount_percent.trim() === '');
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    void load();
  }, [load]);

  const savePosGeneral = async () => {
    if (!canManage) {
      toast.error('ليس لديك صلاحية إدارة الفروع');
      return;
    }
    if (settings.tax_enabled) {
      if (!settings.tax_name.trim()) {
        toast.error('أدخل اسم الضريبة عند تفعيل الضريبة');
        return;
      }
      const rateNum = Number(settings.tax_rate);
      if (!Number.isFinite(rateNum) || rateNum < 0 || rateNum > 100) {
        toast.error('نسبة الضريبة يجب أن تكون رقماً بين 0 و 100');
        return;
      }
    }
    if (settings.service_charge_enabled) {
      const valNum = Number(settings.service_charge_value);
      if (!Number.isFinite(valNum) || valNum < 0) {
        toast.error('قيمة رسوم الخدمة يجب أن تكون رقماً صالحاً أكبر من أو يساوي 0');
        return;
      }
      if (settings.service_charge_type === 'percentage' && valNum > 100) {
        toast.error('نسبة رسوم الخدمة يجب ألا تتجاوز 100%');
        return;
      }
    }
    if (settings.allow_pos_discount && !unlimitedDiscount) {
      const rawMax = settings.max_pos_manual_discount_percent.trim();
      const maxNum = Number(rawMax);
      if (rawMax === '' || !Number.isFinite(maxNum) || maxNum < 0 || maxNum > 100) {
        toast.error('الحد الأقصى للخصم اليدوي يجب أن يكون بين 0 و 100%');
        return;
      }
    }

    setBusy(true);
    try {
      const normalizedForm: BranchSettingsForm = {
        ...settings,
        max_pos_manual_discount_percent: unlimitedDiscount
          ? ''
          : settings.max_pos_manual_discount_percent.trim(),
      };
      // IMPORTANT: Never bundle pos_accepted_payment_methods here so editing Tax/Service/Discount
      // never silently converts a legacy branch into an explicit payment policy.
      await branchesManageAPI.patchSettings(
        branchId,
        buildBranchSettingsPayload(normalizedForm, [
          'currency',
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
        ]),
      );
      await loadCatalog();
      toast.success('تم حفظ إعدادات الضريبة والخدمة والخصومات');
      void hapticSuccess();
      navigation.goBack();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      toast.error(msg);
      void hapticError();
    } finally {
      setBusy(false);
    }
  };

  const commitPaymentMethods = async () => {
    if (!canManage) {
      toast.error('ليس لديك صلاحية إدارة الفروع');
      return;
    }
    setPaymentSaving(true);
    try {
      await branchesManageAPI.patchSettings(branchId, {
        pos_accepted_payment_methods: { ...acceptedMethods },
      });
      setPaymentPolicyExplicit(true);
      setPaymentDirty(false);
      setConfirmPolicyOpen(false);
      await loadCatalog();
      toast.success('تم حفظ سياسة طرق الدفع المقبولة للفرع');
      void hapticSuccess();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
      void hapticError();
    } finally {
      setPaymentSaving(false);
    }
  };

  const handleSavePaymentMethodsPress = () => {
    if (!paymentPolicyExplicit) {
      setConfirmPolicyOpen(true);
      return;
    }
    void commitPaymentMethods();
  };

  if (loading) {
    return (
      <FormScreenLayout title="إعدادات POS" onBack={navigation.goBack}>
        <AppLoadingState message="جاري التحميل…" />
      </FormScreenLayout>
    );
  }

  if (error) {
    return (
      <FormScreenLayout title="إعدادات POS" onBack={navigation.goBack}>
        <AppErrorState message={error} onRetry={() => void load()} />
      </FormScreenLayout>
    );
  }

  const missingAccountWarnings = PAYMENT_METHODS_LIST.filter((m) => {
    if (!m.accountGated || !acceptedMethods[m.key]) return false;
    const counts = paymentReadiness?.eligible_account_counts;
    if (!counts) return false;
    const count = counts[m.key as keyof typeof counts];
    return typeof count === 'number' && count === 0;
  });

  return (
    <FormScreenLayout
      title="إعدادات POS"
      subtitle={branchName ? `\u2068${branchName}\u2069` : undefined}
      onBack={navigation.goBack}
      onSave={canManage ? () => void savePosGeneral() : undefined}
      saveLoading={busy}
    >
      <FormSection title="العملة" icon="payments">
        <View style={isWide ? { maxWidth: 340 } : undefined}>
          <AppSelect
            label="عملة الفرع"
            value={settings.currency}
            options={CURRENCY_OPTIONS}
            onChange={(v) => setSettings((s) => ({ ...s, currency: v || 'EGP' }))}
          />
        </View>
      </FormSection>

      <FormSection title="الضريبة" icon="percent">
        <SwitchRow
          label="تفعيل الضريبة"
          value={settings.tax_enabled}
          onValueChange={(v) => setSettings((s) => ({ ...s, tax_enabled: v }))}
        />
        {settings.tax_enabled ? (
          <>
            <View style={isWide ? styles.twoCol : styles.stackCol}>
              <View style={isWide ? styles.col : undefined}>
                <AppInput
                  label="نسبة الضريبة (%)"
                  required
                  value={settings.tax_rate}
                  onChangeText={(t) => setSettings((s) => ({ ...s, tax_rate: t }))}
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={isWide ? styles.col : undefined}>
                <AppInput
                  label="اسم الضريبة"
                  required
                  value={settings.tax_name}
                  onChangeText={(t) => setSettings((s) => ({ ...s, tax_name: t }))}
                />
              </View>
            </View>
            <SwitchRow
              label="الأسعار شاملة الضريبة"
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
            <View style={isWide ? styles.twoCol : styles.stackCol}>
              <View style={isWide ? styles.col : undefined}>
                <AppSelect
                  label="نوع الرسوم"
                  value={settings.service_charge_type}
                  options={SERVICE_TYPE_OPTS}
                  onChange={(v) =>
                    setSettings((s) => ({ ...s, service_charge_type: v as 'percentage' | 'fixed' }))
                  }
                />
              </View>
              <View style={isWide ? styles.col : undefined}>
                <AppInput
                  label="قيمة الرسوم"
                  required
                  value={settings.service_charge_value}
                  onChangeText={(t) => setSettings((s) => ({ ...s, service_charge_value: t }))}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>
            <View style={isWide ? styles.twoCol : styles.stackCol}>
              <View style={isWide ? styles.col : undefined}>
                <AppSelect
                  label="تطبيق على"
                  value={settings.service_charge_apply_to}
                  options={SERVICE_APPLY_OPTS}
                  onChange={(v) =>
                    setSettings((s) => ({
                      ...s,
                      service_charge_apply_to: v as BranchSettingsForm['service_charge_apply_to'],
                    }))
                  }
                />
              </View>
              <View style={isWide ? styles.col : undefined}>
                <AppInput
                  label="تسمية الرسوم"
                  value={settings.service_charge_label}
                  onChangeText={(t) => setSettings((s) => ({ ...s, service_charge_label: t }))}
                />
              </View>
            </View>
          </>
        ) : null}
      </FormSection>

      <FormSection title="الخصومات والكوبونات" icon="local-offer">
        <SwitchRow
          label="السماح بالخصم اليدوي"
          value={settings.allow_pos_discount}
          onValueChange={(v) => setSettings((s) => ({ ...s, allow_pos_discount: v }))}
        />
        {settings.allow_pos_discount ? (
          <>
            <SwitchRow
              label="بدون حد أقصى للخصم اليدوي"
              value={unlimitedDiscount}
              onValueChange={(v) => {
                setUnlimitedDiscount(v);
                if (v) {
                  setSettings((s) => ({ ...s, max_pos_manual_discount_percent: '' }));
                } else if (!settings.max_pos_manual_discount_percent.trim()) {
                  setSettings((s) => ({ ...s, max_pos_manual_discount_percent: '15' }));
                }
              }}
            />
            {!unlimitedDiscount ? (
              <View style={isWide ? { maxWidth: 340 } : undefined}>
                <AppInput
                  label="الحد الأقصى للخصم اليدوي % (0 - 100)"
                  required
                  value={settings.max_pos_manual_discount_percent}
                  onChangeText={(t) => setSettings((s) => ({ ...s, max_pos_manual_discount_percent: t }))}
                  keyboardType="decimal-pad"
                  placeholder="مثال: 15"
                />
              </View>
            ) : null}
          </>
        ) : null}
        <SwitchRow
          label="السماح بالكوبونات"
          value={settings.allow_pos_coupon}
          onValueChange={(v) => setSettings((s) => ({ ...s, allow_pos_coupon: v }))}
        />
      </FormSection>

      <FormSection
        title="طرق الدفع المقبولة في POS"
        icon="payments"
        subtitle={
          paymentPolicyExplicit
            ? 'سياسة طرق الدفع المخصصة مفعّلة لهذا الفرع'
            : 'تلقائي حسب الحسابات المالية المتاحة للفرع (لم تُفعّل سياسة مخصصة بعد)'
        }
      >
        <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
          <AppBadge
            label={paymentPolicyExplicit ? 'سياسة مخصصة مفعّلة' : 'وضع تلقائي حسب الحسابات'}
            tone={paymentPolicyExplicit ? 'info' : 'neutral'}
            dot
          />
          {paymentDirty ? <AppBadge label="تعديلات غير محفوظة" tone="warning" /> : null}
        </View>

        {missingAccountWarnings.length > 0 ? (
          <AppBanner
            tone="warning"
            message={`تنبيه: الطرق التالية مفعّلة بدون حساب مالي مؤهل مرتبط بالفرع: ${missingAccountWarnings.map((m) => m.label).join('، ')}.`}
          />
        ) : null}

        {PAYMENT_METHODS_LIST.map((method) => {
          const counts = paymentReadiness?.eligible_account_counts;
          const count =
            method.accountGated && counts
              ? counts[method.key as keyof typeof counts]
              : undefined;
          const hint =
            typeof count === 'number'
              ? count > 0
                ? `\u2066${count}\u2069 حساب مالي مؤهل`
                : 'لا يوجد حساب مالي مؤهل للفرع'
              : undefined;
          return (
            <SwitchRow
              key={method.key}
              label={method.label}
              hint={hint}
              value={acceptedMethods[method.key]}
              onValueChange={(v) => {
                setPaymentDirty(true);
                setAcceptedMethods((prev) => ({ ...prev, [method.key]: v }));
              }}
            />
          );
        })}

        {canManage ? (
          <View style={{ gap: spacing.sm, paddingTop: spacing.xs }}>
            <Text style={{ ...textStart, color: c.textMuted, fontSize: 12 }}>
              يُحفظ قسم طرق الدفع بشكل مستقل حتى لا تتأثر سياسة الدفع عند تعديل الضريبة أو رسوم الخدمة.
            </Text>
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
              <AppButton
                title="حفظ سياسة طرق الدفع"
                variant="primary"
                size="sm"
                leftIcon="check"
                loading={paymentSaving}
                disabled={!paymentDirty && paymentPolicyExplicit}
                onPress={handleSavePaymentMethodsPress}
              />
              <AppButton
                title="إدارة الحسابات المالية المؤهلة"
                variant="secondary"
                size="sm"
                leftIcon="bank"
                onPress={() => navigation.navigate('FinancialAccounts')}
              />
            </View>
          </View>
        ) : null}
      </FormSection>

      <ConfirmDialog
        visible={confirmPolicyOpen}
        title="تفعيل سياسة طرق دفع مخصصة"
        message="هذا الفرع يعتمد حالياً على الحسابات المالية المتاحة تلقائياً. حفظ هذا القسم سيفعّل سياسة طرق دفع صريحة للفرع بحيث لا تظهر في شاشة الكاشير إلا الطرق المحددة أعلاه. هل تريد المتابعة؟"
        confirmLabel="حفظ وتفعيل السياسة"
        loading={paymentSaving}
        onConfirm={() => void commitPaymentMethods()}
        onCancel={() => setConfirmPolicyOpen(false)}
      />
    </FormScreenLayout>
  );
}

const styles = StyleSheet.create({
  twoCol: {
    ...flexRow,
    gap: spacing.md,
  },
  stackCol: {
    gap: spacing.md,
  },
  col: {
    flex: 1,
    minWidth: 0,
  },
});
