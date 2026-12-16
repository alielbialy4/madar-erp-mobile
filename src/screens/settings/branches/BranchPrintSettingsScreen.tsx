import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { branchesManageAPI } from '@/api/branchesManage';
import { FormScreenLayout } from '@/components/layout';
import { FormSection, SwitchRow } from '@/components/forms/FormSection';
import { ImagePickerField } from '@/components/forms/ImagePickerField';
import { AppErrorState, AppInlineAlert, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { useBranchSettingsLocale } from '@/utils/branchSettingsCopy';
import { AppButton, AppInput, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { useAuthStore } from '@/store/authStore';
import { usePosStore } from '@/store/posStore';
import { emitDomainInvalidation } from '@/services/cache/domainInvalidation';
import { hasPermission } from '@/utils/permissions';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { resolveReceiptProfile, saveBranchPrintBinding } from '@/services/printing/branchPrintBinding';
import { getPrinterProfilesStrict } from '@/services/printing/printerProfiles';
import { printEngine } from '@/services/printing/printEngine';
import { normalizeBranchPrintSettings } from '@/utils/branchPrintSettings';
import {
  buildBranchSettingsPayload,
  defaultBranchSettingsForm,
  isPrintFontSizeInRange,
  parseBranchSettingsObject,
  PRINT_FONT_SIZE_MAX,
  PRINT_FONT_SIZE_MIN,
  type BranchSettingsForm,
} from '@/utils/branchSettings';
import { isLogoScaleInRange, LOGO_SCALE_MAX, LOGO_SCALE_MIN } from '@/utils/printLogoSize';
import type { BranchManageRow } from '@/types/branches';
import type { PickedImage } from '@/types/api';
import type { PrinterProfile } from '@/types/printing';
import type { SelectOption } from '@/components/ui/AppSelect';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MoreStackParamList } from '@/types/navigation';
import { hapticError, hapticSuccess } from '@/utils/haptics';
import { spacing } from '@/constants/spacing';
import { flexRow, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';

type Props = NativeStackScreenProps<MoreStackParamList, 'BranchPrintSettings'>;

const RECEIPT_PRINT_MODE_OPTIONS: SelectOption[] = [
  {
    label: 'صورة عالية الجودة (عربي واضح)',
    value: 'quality_image',
  },
  {
    label: 'نص سريع (Windows-1256)',
    value: 'fast_text',
  },
];

const PRINT_SETTING_KEYS = [
  'receipt_print_mode',
  'auto_print_receipt',
  'enable_kitchen_print',
  'allow_unpaid_takeaway_kitchen_print',
  'use_server_kitchen_print_queue',
  'receipt_show_print_sequence',
  'print_sequence_max',
  'print_sequence_mode',
  'print_shift_close_report',
  'receipt_show_invoice_number',
  'receipt_show_invoice_barcode',
  'receipt_show_product_category',
  'receipt_show_branch_name',
  'customer_printer_name',
  'customer_printer_profile_id',
  'receipt_header',
  'customer_receipt_footer_message',
  'customer_receipt_developer_footer',
  'receipt_address',
  'receipt_phone',
  'receipt_email',
  'receipt_return_policy',
  'customer_receipt_font_size',
  'kitchen_ticket_font_size',
  'shift_close_font_size',
  'customer_receipt_logo_scale',
  'receipt_footer',
] as const;

function settingsFingerprint(form: BranchSettingsForm): string {
  return JSON.stringify(
    PRINT_SETTING_KEYS.map((key) => [key, form[key]]),
  );
}

export function BranchPrintSettingsScreen({ navigation, route }: Props) {
  const branchId = String(route.params?.id ?? '');
  const c = useColors();
  const toast = useToast();
  const { t } = useBranchSettingsLocale();
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, 'manage_branches');
  const loadCatalog = usePosStore((s) => s.loadCatalog);

  const [branchName, setBranchName] = useState('');
  const [settings, setSettings] = useState<BranchSettingsForm>(defaultBranchSettingsForm());
  const [cashierProfiles, setCashierProfiles] = useState<PrinterProfile[]>([]);
  const [logoPick, setLogoPick] = useState<PickedImage | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedFingerprint, setSavedFingerprint] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await branchesManageAPI.get(branchId);
      const b = extractData<BranchManageRow>(res);
      if (!b) throw new Error('الفرع غير موجود');
      setBranchName(b.name);
      const raw =
        b.settings && typeof b.settings === 'object'
          ? (b.settings as Record<string, unknown>)
          : undefined;
      const parsed = parseBranchSettingsObject(raw);
      setSettings(parsed);
      setSavedFingerprint(settingsFingerprint(parsed));
      setLogoPick(null);
      setCashierProfiles(
        (await getPrinterProfilesStrict(branchId)).filter((p) => p.role === 'cashier'),
      );
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    void load();
  }, [load]);

  const cashierOptions = useMemo<SelectOption[]>(
    () => [
      { label: '— اختر طابعة إيصال —', value: '' },
      ...cashierProfiles.map((p) => ({
        label: `${p.name}${p.ip ? ` · ${p.ip}` : ''}`,
        value: p.id,
      })),
    ],
    [cashierProfiles],
  );

  const selectedProfile = useMemo(
    () => cashierProfiles.find((p) => p.id === settings.customer_printer_profile_id),
    [cashierProfiles, settings.customer_printer_profile_id],
  );

  const isDirty = useMemo(
    () => savedFingerprint !== '' && settingsFingerprint(settings) !== savedFingerprint,
    [savedFingerprint, settings],
  );
  const { confirmLeaveOpen, confirmLeave, cancelLeave, allowNextNavigation } = useUnsavedChangesGuard(
    navigation,
    isDirty && !busy,
  );

  const onPickProfile = (profileId: string) => {
    const profile = cashierProfiles.find((p) => p.id === profileId);
    setSettings((s) => ({
      ...s,
      customer_printer_profile_id: profileId,
      customer_printer_name: profile?.name ?? s.customer_printer_name,
    }));
  };

  const save = async () => {
    if (!canManage) {
      toast.error('ليس لديك صلاحية manage_branches');
      return;
    }
    const sizes = [
      parseInt(settings.customer_receipt_font_size, 10),
      parseInt(settings.kitchen_ticket_font_size, 10),
      parseInt(settings.shift_close_font_size, 10),
    ];
    if (sizes.some((n) => !isPrintFontSizeInRange(n))) {
      toast.error(`حجم الخط يجب أن يكون بين ${PRINT_FONT_SIZE_MIN} و ${PRINT_FONT_SIZE_MAX}`);
      return;
    }
    const logoScale = parseInt(settings.customer_receipt_logo_scale, 10);
    if (!isLogoScaleInRange(logoScale)) {
      toast.error(`حجم اللوجو يجب أن يكون بين ${LOGO_SCALE_MIN} و ${LOGO_SCALE_MAX}٪`);
      return;
    }
    if (settings.print_sequence_mode === 'wrap_from_one' && settings.print_sequence_max.trim() === '') {
      toast.error('وضع اللف من 1 يتطلب حداً أقصى لرقم تذكرة المطبخ.');
      return;
    }
    setBusy(true);
    try {
      if (logoPick) {
        const logoRes = await branchesManageAPI.uploadReceiptLogo(branchId, logoPick);
        const url = extractData<{ logo_url?: string }>(logoRes)?.logo_url;
        if (url) setSettings((s) => ({ ...s, receipt_logo_url: url }));
      }
      const profile = selectedProfile;
      if (profile) {
        setSettings((s) => ({ ...s, customer_printer_name: profile.name }));
      }
      await branchesManageAPI.patchSettings(
        branchId,
        buildBranchSettingsPayload(
          {
            ...settings,
            customer_printer_name: profile?.name ?? settings.customer_printer_name,
          },
          [...PRINT_SETTING_KEYS],
        ),
      );
      if (settings.customer_printer_profile_id) {
        await saveBranchPrintBinding(branchId, settings.customer_printer_profile_id);
      }
      setSavedFingerprint(settingsFingerprint(settings));
      emitDomainInvalidation('branches', 'kitchen');
      await loadCatalog();
      toast.success('تم حفظ إعدادات الطباعة');
      void hapticSuccess();
      allowNextNavigation();
      navigation.goBack();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
      void hapticError();
    } finally {
      setBusy(false);
    }
  };

  const warnIfUnsaved = () => {
    if (!isDirty) return false;
    toast.show('الإعدادات غير محفوظة — قد يختلف مسار البيع عن الاختبار حتى تحفظ.', 'warning');
    return true;
  };

  const onTestPrint = async (action: 'connection' | 'page') => {
    if (!selectedProfile) {
      toast.error('اختر طابعة إيصال أولاً');
      return;
    }
    warnIfUnsaved();
    setTesting(true);
    try {
      if (action === 'connection') await printEngine.testConnection(selectedProfile);
      else await printEngine.printTestPage(selectedProfile);
      toast.success(action === 'connection' ? 'تم الاتصال' : 'تم إرسال أمر الطباعة');
      if (action === 'page' && !settings.auto_print_receipt) {
        toast.show(
          'الاختبار نجح — لكن البيع لن يطبع حتى تفعّل «طباعة إيصال تلقائياً بعد البيع» وتحفظ.',
          'warning',
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'فشلت العملية');
    } finally {
      setTesting(false);
    }
  };

  const onTestSaleReceipt = async () => {
    warnIfUnsaved();
    setTesting(true);
    try {
      const catalogSettings = buildBranchSettingsPayload(settings, [...PRINT_SETTING_KEYS]);
      const profile = await resolveReceiptProfile(
        branchId,
        String(catalogSettings.customer_printer_profile_id ?? '') || null,
      );
      if (!profile) {
        toast.error('لم تُحدَّد طابعة إيصال — اختر طابعة واحفظ الإعدادات.');
        return;
      }
      const printSettings = normalizeBranchPrintSettings(catalogSettings as Record<string, unknown>);
      await printEngine.printReceipt(
        {
          branch_name: printSettings.receipt_show_branch_name ? branchName : undefined,
          cashier_name: user?.name,
          customer_name: 'عميل تجريبي',
          date: new Date().toLocaleString('ar-EG-u-nu-latn'),
          server_invoice_number: 'TEST-001',
          print_sequence: 42,
          order_type: 'dine_in',
          table_name: 'طاولة 5',
          items: [
            {
              name: 'منتج تجريبي',
              quantity: 2,
              unit_price: 50,
              line_total: 100,
              category_name: 'مشروبات',
            },
            {
              name: 'اختبار إيصال بيع',
              quantity: 1,
              unit_price: 25,
              line_total: 25,
              options: [{ group_title: 'الحجم', options: [{ name: 'كبير', applied_price: 5 }] }],
            },
          ],
          subtotal: 125,
          discount: 5,
          tax: 0,
          delivery_fee: 0,
          total: 120,
          paid: 150,
          change: 30,
          payment_type: 'نقدي',
          show_subtotal: true,
          coupon_code: 'SAVE10',
          coupon_discount: 5,
          notes: 'ملاحظة تجريبية',
          _printSettings: printSettings,
        },
        profile,
      );
      toast.success('تم إرسال إيصال بيع تجريبي (نفس مسار البيع)');
      if (!settings.auto_print_receipt) {
        toast.show('تذكير: فعّل الطباعة التلقائية بعد البيع واحفظ لتطبع بعد كل عملية.', 'warning');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'فشلت العملية');
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <FormScreenLayout title={t('الطباعة والإيصالات', 'Printing & Receipts')} onBack={navigation.goBack}>
        <AppLoadingState message={t('جاري التحميل…', 'Loading…')} />
      </FormScreenLayout>
    );
  }

  if (error) {
    return (
      <FormScreenLayout title={t('الطباعة والإيصالات', 'Printing & Receipts')} onBack={navigation.goBack}>
        <AppErrorState message={error} onRetry={() => void load()} />
      </FormScreenLayout>
    );
  }

  return (
    <FormScreenLayout
      title={t('الطباعة والإيصالات', 'Printing & Receipts')}
      subtitle={branchName}
      onBack={navigation.goBack}
      onSave={canManage ? () => void save() : undefined}
      saveLoading={busy}
      saveDisabled={busy || !isDirty}
      saveLabel={isDirty ? t('حفظ التغييرات', 'Save changes') : t('لا توجد تغييرات', 'No changes')}
    >
      <AppInlineAlert
        tone="info"
        message={t(
          'على الموبايل يُرسل الإيصال لملف الكاشير (IP:9100 أو بلوتوث) — وليس لاسم طابعة ويندوز كما في الفرونت.',
          'On mobile, receipts are sent to the cashier printer profile (IP:9100 or Bluetooth) rather than a Windows printer name.',
        )}
      />
      {settings.use_server_kitchen_print_queue ? (
        <AppInlineAlert
          tone="warning"
          message={t(
            'طابور طباعة السيرفر مفعّل: لن تُطبع تذاكر مطبخ من هذا الجهاز. عطّله لاستخدام طابعات IP المحلية.',
            'Server kitchen print queue is enabled: local kitchen tickets will not print from this device.',
          )}
        />
      ) : null}
      {!settings.auto_print_receipt ? (
        <AppInlineAlert
          tone="warning"
          message={t(
            'الطباعة التلقائية بعد البيع معطّلة — اختبار الطابعة قد ينجح لكن البيع لن يطبع حتى تفعّل الخيار أدناه وتحفظ.',
            'Auto-print after sale is off — test prints work, but POS sales will not print automatically until enabled and saved.',
          )}
        />
      ) : null}
      <AppInlineAlert
        tone="info"
        message={t(
          'رموز غريبة على الإيصال (± ä ¬)؟ جرّب ترميز «UTF-8 صورة» أو Clone + CP864 من إعدادات الطابعة.',
          'Garbled characters on receipts? Try "UTF-8 Image" encoding or Clone + CP864 in printer settings.',
        )}
      />
      {selectedProfile && selectedProfile.encoding !== 'utf8_image' ? (
        <AppInlineAlert
          tone="warning"
          message={t(
            `طابعة الكاشير على ترميز «${selectedProfile.encoding}» نص — للعربي الموصى به: UTF-8 صورة. عدّل من إعدادات الطابعة.`,
            `Cashier printer uses "${selectedProfile.encoding}" text mode — UTF-8 Image is recommended for Arabic.`,
          )}
        />
      ) : null}
      {isDirty ? (
        <AppInlineAlert
          tone="info"
          message={t(
            'لديك تغييرات غير محفوظة — احفظ قبل البيع ليطبّق الإعداد الجديد.',
            'You have unsaved changes — save before selling to apply the new configuration.',
          )}
        />
      ) : null}
      <FormSection title={t('طابعة الإيصال الافتراضية', 'Default Receipt Printer')} icon="print">
        {cashierProfiles.length === 0 ? (
          <View style={{ gap: spacing.sm }}>
            <Text style={{ color: c.textMuted }}>{t('لا توجد طابعة كاشير لهذا الفرع.', 'No cashier printer configured for this branch.')}</Text>
            <AppButton
              title={t('إضافة طابعة كاشير', 'Add Cashier Printer')}
              onPress={() =>
                navigation.navigate('PrinterProfileForm', { branchId, presetRole: 'cashier' })
              }
            />
          </View>
        ) : (
          <>
            <AppSelect
              label={t('طابعة الإيصال', 'Receipt Printer')}
              value={settings.customer_printer_profile_id || null}
              options={cashierOptions}
              onChange={onPickProfile}
            />
            <View style={{ ...flexRow, gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <AppButton
                  title={t('اختبار اتصال', 'Test Connection')}
                  variant="outline"
                  onPress={() => void onTestPrint('connection')}
                  loading={testing}
                  disabled={!selectedProfile}
                />
              </View>
              <View style={{ flex: 1 }}>
                <AppButton
                  title={t('طباعة تجريبية', 'Test Page')}
                  variant="outline"
                  onPress={() => void onTestPrint('page')}
                  loading={testing}
                  disabled={!selectedProfile}
                />
              </View>
            </View>
            <AppButton
              title={t('اختبار إيصال بيع (مسار POS)', 'Test Sale Receipt (POS Flow)')}
              variant="outline"
              onPress={() => void onTestSaleReceipt()}
              loading={testing}
              disabled={!selectedProfile}
            />
            <AppButton
              title={t('إدارة طابعات الفرع', 'Manage Branch Printers')}
              variant="secondary"
              onPress={() => navigation.navigate('PrinterProfiles', { branchId })}
            />
          </>
        )}
      </FormSection>

      <FormSection title={t('سلوك الطباعة', 'Print Behavior')} icon="settings">
        <AppSelect
          label={t('وضع طباعة الإيصال', 'Receipt Print Mode')}
          options={RECEIPT_PRINT_MODE_OPTIONS}
          value={settings.receipt_print_mode}
          onChange={(v) =>
            setSettings((s) => ({
              ...s,
              receipt_print_mode: v === 'fast_text' ? 'fast_text' : 'quality_image',
            }))
          }
        />
        <Text style={{ color: c.textMuted, fontSize: 12, ...textStart }}>
          {t('النص السريع ~1 ثانية · الصورة ~3–4 ثوانٍ', 'Fast text ~1s · High-quality image ~3–4s')}
        </Text>
        <SwitchRow
          label={t('طباعة إيصال تلقائياً بعد البيع', 'Auto-Print Receipt After Sale')}
          value={settings.auto_print_receipt}
          onValueChange={(v) => setSettings((s) => ({ ...s, auto_print_receipt: v }))}
        />
        <SwitchRow
          label={t('طباعة المطبخ', 'Kitchen Printing')}
          value={settings.enable_kitchen_print}
          onValueChange={(v) =>
            setSettings((s) => ({
              ...s,
              enable_kitchen_print: v,
              allow_unpaid_takeaway_kitchen_print: v ? s.allow_unpaid_takeaway_kitchen_print : false,
            }))
          }
        />
        <SwitchRow
          label={t('السماح بطباعة التيك أواي للمطبخ قبل الدفع', 'Allow Unpaid Takeaway Kitchen Print')}
          hint={
            !settings.enable_kitchen_print
              ? t('يتطلب تفعيل طباعة المطبخ أولاً.', 'Requires Kitchen Printing to be enabled first.')
              : t(
                  'يتيح حفظ طلبات السفري وإرسالها للمطبخ قبل التحصيل',
                  'Allows holding unpaid takeaway orders and sending them to the kitchen before collection',
                )
          }
          value={settings.enable_kitchen_print ? settings.allow_unpaid_takeaway_kitchen_print : false}
          disabled={!settings.enable_kitchen_print}
          onValueChange={(v) =>
            setSettings((s) => ({
              ...s,
              allow_unpaid_takeaway_kitchen_print: s.enable_kitchen_print ? v : false,
            }))
          }
        />
        <SwitchRow
          label={t('طابور طباعة السيرفر', 'Server Kitchen Print Queue')}
          hint={t('يتخطى الطباعة المحلية للمطبخ', 'Skips local kitchen printing')}
          value={settings.use_server_kitchen_print_queue}
          onValueChange={(v) => setSettings((s) => ({ ...s, use_server_kitchen_print_queue: v }))}
        />
        <SwitchRow
          label={t('طباعة تقرير إغلاق الوردية', 'Print Shift Close Report')}
          value={settings.print_shift_close_report}
          onValueChange={(v) => setSettings((s) => ({ ...s, print_shift_close_report: v }))}
        />
      </FormSection>

      <FormSection title={t('محتوى الإيصال', 'Receipt Content')} icon="receipt-long">
        <SwitchRow
          label={t('رقم الفاتورة', 'Invoice Number')}
          value={settings.receipt_show_invoice_number}
          onValueChange={(v) => setSettings((s) => ({ ...s, receipt_show_invoice_number: v }))}
        />
        <SwitchRow
          label={t('باركود الفاتورة', 'Invoice Barcode')}
          value={settings.receipt_show_invoice_barcode}
          onValueChange={(v) => setSettings((s) => ({ ...s, receipt_show_invoice_barcode: v }))}
        />
        <SwitchRow
          label={t('تصنيف المنتج', 'Product Category')}
          value={settings.receipt_show_product_category}
          onValueChange={(v) => setSettings((s) => ({ ...s, receipt_show_product_category: v }))}
        />
        <SwitchRow
          label={t('اسم الفرع', 'Branch Name')}
          value={settings.receipt_show_branch_name}
          onValueChange={(v) => setSettings((s) => ({ ...s, receipt_show_branch_name: v }))}
        />
        <SwitchRow
          label={t('تسلسل الطباعة', 'Print Sequence')}
          value={settings.receipt_show_print_sequence}
          onValueChange={(v) => setSettings((s) => ({ ...s, receipt_show_print_sequence: v }))}
        />
        {settings.receipt_show_print_sequence ? (
          <>
            <AppSelect
              label={t('تسلسل رقم تذكرة المطبخ', 'Kitchen Ticket Sequence Mode')}
              value={settings.print_sequence_mode}
              options={[
                { label: t('تسلسل الفرع (الحالي)', 'Branch continuous'), value: 'branch_continuous' },
                { label: t('ابدأ من 1 عند كل فتح', 'Wrap from 1'), value: 'wrap_from_one' },
                { label: t('الكاشير يختار البداية', 'Manual cashier start'), value: 'manual_start' },
              ]}
              onChange={(v) =>
                setSettings((s) => ({
                  ...s,
                  print_sequence_mode: (v as BranchSettingsForm['print_sequence_mode']) || 'branch_continuous',
                }))
              }
            />
            <AppInput
              label={t('أقصى تسلسل تذكرة مطبخ (فارغ = بدون لف)', 'Max kitchen sequence (blank = no wrap)')}
              value={settings.print_sequence_max}
              onChangeText={(v) => setSettings((s) => ({ ...s, print_sequence_max: v.replace(/\D/g, '') }))}
              keyboardType="number-pad"
            />
          </>
        ) : null}
      </FormSection>

      <FormSection title={t('أحجام الخط', 'Font Sizes')} icon="format-size">
        <AppInput
          label={t('حجم خط الإيصال', 'Receipt Font Size')}
          value={settings.customer_receipt_font_size}
          onChangeText={(v) => setSettings((s) => ({ ...s, customer_receipt_font_size: v }))}
          keyboardType="number-pad"
        />
        <AppInput
          label={t('حجم خط المطبخ', 'Kitchen Ticket Font Size')}
          value={settings.kitchen_ticket_font_size}
          onChangeText={(v) => setSettings((s) => ({ ...s, kitchen_ticket_font_size: v }))}
          keyboardType="number-pad"
        />
        {settings.print_shift_close_report ? (
          <AppInput
            label={t('حجم خط إغلاق الوردية', 'Shift Close Font Size')}
            value={settings.shift_close_font_size}
            onChangeText={(v) => setSettings((s) => ({ ...s, shift_close_font_size: v }))}
            keyboardType="number-pad"
          />
        ) : null}
      </FormSection>

      <FormSection title={t('ترويسة وتذييل', 'Header & Footer')} icon="article">
        <AppInput
          label={t('ترويسة الإيصال', 'Receipt Header')}
          value={settings.receipt_header}
          onChangeText={(v) => setSettings((s) => ({ ...s, receipt_header: v }))}
          multiline
        />
        <AppInput
          label={t('رسالة تذييل العميل', 'Customer Footer Message')}
          value={settings.customer_receipt_footer_message}
          onChangeText={(v) => setSettings((s) => ({ ...s, customer_receipt_footer_message: v }))}
          multiline
        />
        <AppInput
          label={t('عنوان على الإيصال', 'Receipt Address')}
          value={settings.receipt_address}
          onChangeText={(v) => setSettings((s) => ({ ...s, receipt_address: v }))}
        />
        <AppInput
          label={t('هاتف على الإيصال', 'Receipt Phone')}
          value={settings.receipt_phone}
          onChangeText={(v) => setSettings((s) => ({ ...s, receipt_phone: v }))}
        />
        <AppInput
          label={t('سياسة الإرجاع', 'Return Policy')}
          value={settings.receipt_return_policy}
          onChangeText={(v) => setSettings((s) => ({ ...s, receipt_return_policy: v }))}
          multiline
        />
        <AppInput
          label={t('بريد على الإيصال', 'Receipt Email')}
          value={settings.receipt_email}
          onChangeText={(v) => setSettings((s) => ({ ...s, receipt_email: v }))}
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <AppInput
          label={t('تذييل المطور', 'Developer Footer')}
          value={settings.customer_receipt_developer_footer}
          onChangeText={(v) => setSettings((s) => ({ ...s, customer_receipt_developer_footer: v }))}
          multiline
        />
        <AppInput
          label={t('تذييل إضافي', 'Additional Footer')}
          value={settings.receipt_footer}
          onChangeText={(v) => setSettings((s) => ({ ...s, receipt_footer: v }))}
          multiline
        />
        <ImagePickerField
          label={t('شعار الإيصال', 'Receipt Logo')}
          remoteUrl={settings.receipt_logo_url}
          value={logoPick}
          onChange={setLogoPick}
        />
        <AppInput
          label={t('حجم اللوجو على الإيصال (%)', 'Receipt Logo Scale (%)')}
          value={settings.customer_receipt_logo_scale}
          onChangeText={(v) => setSettings((s) => ({ ...s, customer_receipt_logo_scale: v.replace(/\D/g, '') }))}
          keyboardType="number-pad"
        />
      </FormSection>
      <ConfirmDialog
        visible={confirmLeaveOpen}
        title={t('تجاهل التغييرات غير المحفوظة؟', 'Discard unsaved changes?')}
        message={t('لديك تعديلات غير محفوظة في إعدادات الطباعة. هل تريد الخروج دون حفظ؟', 'You have unsaved print settings changes. Leave without saving?')}
        confirmLabel={t('خروج دون حفظ', 'Discard')}
        cancelLabel={t('متابعة التعديل', 'Keep editing')}
        onConfirm={confirmLeave}
        onCancel={cancelLeave}
      />
    </FormScreenLayout>
  );
}
