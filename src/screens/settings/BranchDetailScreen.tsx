import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { branchesManageAPI } from '@/api/branchesManage';
import { AppScreen } from '@/components/layout';
import { AppButton, AppSearchField } from '@/components/ui';
import { AppText } from '@/components/ui/AppText';
import { AppErrorState, AppLoadingState } from '@/components/feedback';
import {
  SettingsNavigationRow,
  SettingsSection,
  SettingsStatusBanner,
  SettingsValueRow,
} from '@/components/settings/SettingsPrimitives';
import { useBranchPrintSummary } from '@/hooks/useBranchPrintSummary';
import { usePermissions } from '@/hooks/usePermissions';
import { useBranchSettingsLocale } from '@/utils/branchSettingsCopy';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { parseBranchSettingsObject } from '@/utils/branchSettings';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import type { BranchManageRow } from '@/types/branches';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MoreStackParamList } from '@/types/navigation';

type Props = NativeStackScreenProps<MoreStackParamList, 'BranchDetail'>;

type SearchEntry = {
  id: string;
  title: string;
  subtitle: string;
  keywords: string;
  section: string;
  visible: boolean;
  onPress: () => void;
};

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'نقدي',
  card: 'بطاقة / شبكة',
  electronic_wallet: 'محفظة إلكترونية',
  instapay: 'إنستا باي',
  bank_transfer: 'تحويل بنكي',
  payment_gateway: 'بوابة دفع',
};

export function BranchDetailScreen({ route, navigation }: Props) {
  const id = String(route.params?.id ?? '');
  const c = useColors();
  const { width } = useWindowDimensions();
  const isTablet = width >= 900;

  const activeBranch = useBranchStore((s) => s.activeBranch);
  const switchBranch = useBranchStore((s) => s.switchBranch);
  const printSummary = useBranchPrintSummary(id);
  const { t } = useBranchSettingsLocale();
  const { can, hasFeature } = usePermissions();

  const canManageBranches = can('manage_branches') || can('access_admin_routes');
  const canManageDining = can('manage_dining');
  const canQrOrdering =
    hasFeature('qr_table_ordering') &&
    (can('manage_ordering') || can('view_ordering_requests') || can('process_sales') || can('manage_dining'));
  const multiRegisterAdmin =
    hasFeature('multi_register') &&
    (can('configure_pos_registers') || can('access_admin_routes') || can('manage_branches'));

  const [branch, setBranch] = useState<BranchManageRow | null>(null);
  const [readiness, setReadiness] = useState<{
    policy_active?: boolean;
    eligible_account_counts?: Record<string, number>;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, rRes] = await Promise.all([
        branchesManageAPI.get(id),
        branchesManageAPI.posPaymentReadiness(id).catch(() => null),
      ]);
      setBranch(extractData<BranchManageRow>(bRes) ?? null);
      setReadiness(
        rRes
          ? (extractData<{ policy_active?: boolean; eligible_account_counts?: Record<string, number> }>(rRes) ?? null)
          : null,
      );
      setError(null);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const parsedSettings = useMemo(() => {
    const raw =
      branch?.settings && typeof branch.settings === 'object'
        ? (branch.settings as Record<string, unknown>)
        : undefined;
    return parseBranchSettingsObject(raw);
  }, [branch]);

  const isMultiRegisterMode = branch?.register_mode === 'multi_register';
  const isActivePos = activeBranch?.id === id;
  const isInactive = branch?.status === 'inactive';

  const blockedPaymentMethods = useMemo(() => {
    const counts = readiness?.eligible_account_counts;
    if (!counts) return [];
    return Object.entries(PAYMENT_METHOD_LABELS)
      .filter(([key]) => {
        const enabled = Boolean(
          parsedSettings.pos_accepted_payment_methods[
            key as keyof typeof parsedSettings.pos_accepted_payment_methods
          ],
        );
        return enabled && Number(counts[key] ?? 0) === 0;
      })
      .map(([, label]) => label);
  }, [parsedSettings.pos_accepted_payment_methods, readiness]);

  const registerModeLabel = isMultiRegisterMode
    ? t('نقاط بيع مستقلة (درج لكل كاشير)', 'Independent POS Registers (per cashier)')
    : t('درج نقدي مشترك للفرع', 'Shared Branch Cash Drawer');

  const printStatusLabel = printSummary.loading
    ? t('جاري التحميل…', 'Loading…')
    : printSummary.hasDefaultReceipt
      ? printSummary.defaultReceiptName
      : t('غير محددة', 'Not set');

  const searchEntries: SearchEntry[] = useMemo(
    () => [
      {
        id: 'general-identity',
        title: t('بيانات الفرع والموقع والتواصل', 'Branch Identity, Location & Contact'),
        subtitle: t(
          'اسم الفرع، الكود، الحالة، الهاتف، العنوان، والمخزن والخزينة الافتراضية',
          'Branch name, code, status, phone, address, default warehouse & vault',
        ),
        keywords: 'بيانات الفرع الاسم الكود الحالة رئيسي موقع عنوان هاتف بريد مخزن خزينة branch identity warehouse vault',
        section: t('الهوية والمخزون والحسابات', 'Identity, Warehouse & Vault'),
        visible: canManageBranches,
        onPress: () => navigation.navigate('BranchForm', { id }),
      },
      {
        id: 'pos-tax-discount',
        title: t('الضرائب ورسوم الخدمة والخصومات', 'Taxes, Service Charge & Discounts'),
        subtitle: t(
          'نسبة الضريبة، شمولية الضريبة، رسوم الخدمة، وحد الخصم اليدوي للكاشير',
          'Tax rate, tax-inclusive mode, service charge, and manual cashier discount cap',
        ),
        keywords: 'ضريبة خدمة خصم كوبون نقطة البيع tax vat service charge discount coupon',
        section: t('المبيعات والضرائب وطرق الدفع', 'Sales, Taxes & Payments'),
        visible: true,
        onPress: () => navigation.navigate('BranchPosSettings', { id }),
      },
      {
        id: 'pos-payments',
        title: t('طرق الدفع وجاهزية الحسابات', 'Payment Methods & Account Readiness'),
        subtitle:
          blockedPaymentMethods.length > 0
            ? t(`تنبيه: ${blockedPaymentMethods.join('، ')} بدون حساب مالي مؤهل`, `Warning: ${blockedPaymentMethods.join(', ')} missing eligible account`)
            : t('تفعيل النقدي، البطاقة، المحافظ الإلكترونية، الآجل والتقسيط', 'Configure cash, card, e-wallets, credit & installments'),
        keywords: 'دفع طرق الدفع نقدي بطاقة شبكة فيزا انستا باي تحويل بنكي محفظة آجل تقسيط payment cash card wallet credit',
        section: t('المبيعات والضرائب وطرق الدفع', 'Sales, Taxes & Payments'),
        visible: true,
        onPress: () => navigation.navigate('BranchPosSettings', { id }),
      },
      {
        id: 'registers-list',
        title: t('نقاط البيع والأدراج النقدية', 'POS Registers & Cash Drawers'),
        subtitle: t(
          'إضافة وتفعيل نقاط البيع، ربط الجهاز، ومتابعة حالة الأدراج والجلسات',
          'Add & activate registers, bind devices, and monitor drawer sessions',
        ),
        keywords: 'نقاط البيع درج أدراج كاشير جلسة جهاز register drawer pos session',
        section: t('نقاط البيع والورديات', 'POS Registers & Shifts'),
        visible: multiRegisterAdmin,
        onPress: () =>
          navigation.navigate('BranchRegisters', {
            branchId: id,
            branchName: branch?.name ?? undefined,
          }),
      },
      {
        id: 'registers-upgrade',
        title: t('تفعيل نقاط البيع المستقلة', 'Enable Independent POS Registers'),
        subtitle: t(
          'معالج آمن للانتقال من الدرج المشترك إلى درج مستقل لكل نقطة بيع',
          'Guided wizard to move from shared drawer to independent cashier drawers',
        ),
        keywords: 'تفعيل ترقية نقاط بيع مستقلة درج مشترك تحول upgrade multi register',
        section: t('نقاط البيع والورديات', 'POS Registers & Shifts'),
        visible: multiRegisterAdmin && !isMultiRegisterMode,
        onPress: () =>
          navigation.navigate('BranchMultiRegisterUpgrade', {
            branchId: id,
            branchName: branch?.name ?? undefined,
          }),
      },
      {
        id: 'registers-cutover',
        title: t('التحول المتقدم لوضع نقاط البيع', 'Switch POS Register Mode'),
        subtitle: t('فحص جاهزية الفرع وإدارة التحول بين أوضاع التشغيل', 'Check readiness and switch between operating modes'),
        keywords: 'تحول وضع نقاط البيع جاهزية سجل التحولات cutover transition',
        section: t('نقاط البيع والورديات', 'POS Registers & Shifts'),
        visible: multiRegisterAdmin && isMultiRegisterMode,
        onPress: () =>
          navigation.navigate('BranchMultiRegisterCutover', {
            branchId: id,
            branchName: branch?.name ?? undefined,
          }),
      },
      {
        id: 'print-hub',
        title: t('الطابعات والإيصالات والمطبخ', 'Printing, Receipts & Kitchen'),
        subtitle: t(
          'إعدادات الفاتورة، طابعة الكاشير، طابعات المطبخ وتوجيه الأصناف',
          'Receipt layout, cashier printer, kitchen printers & routing',
        ),
        keywords: 'طباعة إيصال فاتورة طابعة مطبخ باركود شعار خط printer receipt kitchen',
        section: t('الطباعة والإيصالات والمطبخ', 'Printing, Receipts & Kitchen'),
        visible: true,
        onPress: () => navigation.navigate('BranchPrintHub', { id }),
      },
      {
        id: 'dining-halls',
        title: t('القاعات والطاولات', 'Dining Halls & Tables'),
        subtitle: t('تنظيم صالات الطعام وإدارة الطاولات في هذا الفرع', 'Manage dining halls and tables for this branch'),
        keywords: 'قاعات صالات طاولات صالة dining halls tables',
        section: t('عمليات المطعم والطلبات', 'Dining & QR Operations'),
        visible: canManageDining,
        onPress: () => navigation.navigate('Dining'),
      },
      {
        id: 'qr-incoming',
        title: t('طلبات QR الواردة', 'Incoming QR Orders'),
        subtitle: t('استقبال ومراجعة طلبات العملاء عبر رمز الطاولة', 'Receive and review customer table QR orders'),
        keywords: 'طلبات QR طاولة باركود واردة ordering incoming',
        section: t('عمليات المطعم والطلبات', 'Dining & QR Operations'),
        visible: canQrOrdering,
        onPress: () => navigation.navigate('OrderingIncoming'),
      },
      {
        id: 'qr-settings',
        title: t('إعدادات طلبات QR', 'QR Ordering Settings'),
        subtitle: t('تفعيل قائمة الطلب الذاتي وقواعد استقبال الطلبات', 'Configure self-ordering menu and acceptance rules'),
        keywords: 'إعدادات طلبات QR قائمة طلب ذاتي ordering settings',
        section: t('عمليات المطعم والطلبات', 'Dining & QR Operations'),
        visible: canQrOrdering && can('manage_ordering'),
        onPress: () => navigation.navigate('OrderingSettings'),
      },
    ],
    [
      blockedPaymentMethods,
      branch?.name,
      can,
      canManageBranches,
      canManageDining,
      canQrOrdering,
      id,
      isMultiRegisterMode,
      multiRegisterAdmin,
      navigation,
      t,
    ],
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const matchingEntries = useMemo(() => {
    if (!normalizedQuery) return [];
    return searchEntries.filter(
      (entry) =>
        entry.visible &&
        (entry.title.toLowerCase().includes(normalizedQuery) ||
          entry.subtitle.toLowerCase().includes(normalizedQuery) ||
          entry.keywords.toLowerCase().includes(normalizedQuery)),
    );
  }, [normalizedQuery, searchEntries]);

  if (loading && !branch) {
    return (
      <AppScreen title="إعدادات الفرع" onBack={navigation.goBack}>
        <AppLoadingState message="جاري تحميل إعدادات الفرع…" />
      </AppScreen>
    );
  }

  if (error && !branch) {
    return (
      <AppScreen title="إعدادات الفرع" onBack={navigation.goBack}>
        <AppErrorState message={error} onRetry={() => void load()} />
      </AppScreen>
    );
  }

  const branchIdentityCard = (
    <View style={[styles.heroCard, { backgroundColor: c.signatureNavy, borderColor: c.elevatedNavy }]}>
      <View style={[styles.heroAccent, { backgroundColor: c.brandAccent }]} />
      <View style={styles.heroBody}>
        <View style={styles.heroTopRow}>
          <View style={styles.heroTitleCol}>
            <View style={styles.heroBadgeRow}>
              <View
                style={[
                  styles.heroPill,
                  { backgroundColor: isInactive ? 'rgba(239,68,68,0.22)' : 'rgba(52,211,153,0.18)' },
                ]}
              >
                <AppText style={[styles.heroPillText, { color: isInactive ? '#FCA5A5' : '#6EE7B7' }]}>
                  {isInactive ? t('غير نشط', 'Inactive') : t('فرع نشط', 'Active Branch')}
                </AppText>
              </View>
              {branch?.is_main ? (
                <View style={[styles.heroPill, { backgroundColor: 'rgba(232,85,46,0.22)' }]}>
                  <AppText style={[styles.heroPillText, { color: '#FDBA74' }]}>{t('الفرع الرئيسي', 'Main Branch')}</AppText>
                </View>
              ) : null}
              {branch?.code ? (
                <AppText style={[styles.codeText, { color: c.iceSilver }]}>{branch.code}</AppText>
              ) : null}
            </View>
            <AppText style={styles.heroTitle}>{branch?.name ?? t('إعدادات الفرع', 'Branch Settings')}</AppText>
            <AppText style={[styles.heroSubtitle, { color: c.iceSilver }]}>{registerModeLabel}</AppText>
          </View>
        </View>

        {!isActivePos ? (
          <AppButton
            title={t('تفعيل كفرع العمل الحالي في نقطة البيع', 'Set as Active POS Branch')}
            variant="primary"
            onPress={() => void switchBranch(id)}
          />
        ) : (
          <View style={[styles.activePosPill, { backgroundColor: c.elevatedNavy }]}>
            <AppText style={styles.activePosText}>{t('✓ هذا هو الفرع النشط حالياً في نقطة البيع', '✓ Currently active branch in POS')}</AppText>
          </View>
        )}
      </View>
    </View>
  );

  const actionableAlerts = (
    <>
      {!printSummary.loading && !printSummary.hasDefaultReceipt ? (
        <SettingsStatusBanner
          title={t('لم تُحدَّد طابعة إيصالات لهذا الفرع', 'No receipt printer configured for this branch')}
          message={t(
            'حدد طابعة الفواتير وسلوك الطباعة التلقائية حتى تصدر الإيصالات بشكل منتظم بعد البيع.',
            'Select a receipt printer and auto-print behavior so receipts print reliably after checkout.',
          )}
          tone="warning"
          actionLabel={t('إعداد الطباعة', 'Configure Printing')}
          onAction={() => navigation.navigate('BranchPrintHub', { id })}
        />
      ) : null}
      {blockedPaymentMethods.length > 0 ? (
        <SettingsStatusBanner
          title={t('طرق دفع مفعّلة بدون حساب مالي مرتبط', 'Enabled payment methods missing linked account')}
          message={t(
            `الطرق التالية مفعّلة ولكن لا يوجد لها حساب مالي مؤهل في هذا الفرع: ${blockedPaymentMethods.join('، ')}.`,
            `The following enabled methods lack an eligible financial account in this branch: ${blockedPaymentMethods.join(', ')}.`,
          )}
          tone="warning"
          actionLabel={t('مراجعة طرق الدفع', 'Review Payment Methods')}
          onAction={() => navigation.navigate('BranchPosSettings', { id })}
        />
      ) : null}
    </>
  );

  const settingsColumn = (
    <View style={styles.column}>
      <AppSearchField
        compact
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder={t('ابحث في الإعدادات (ضريبة، خصم، دفع، طابعة، درج...)', 'Search settings (tax, discount, payment, printer, drawer...)')}
      />

      {normalizedQuery ? (
        <SettingsSection
          title={t('نتائج البحث', 'Search Results')}
          icon="search"
          badge={`${matchingEntries.length}`}
          badgeTone={matchingEntries.length > 0 ? 'accent' : 'neutral'}
        >
          {matchingEntries.length === 0 ? (
            <SettingsValueRow
              label={t('لا توجد إعدادات مطابقة', 'No matching settings')}
              value={t('جرّب كلمة أخرى', 'Try another keyword')}
              showDivider={false}
            />
          ) : (
            matchingEntries.map((entry, idx) => (
              <SettingsNavigationRow
                key={entry.id}
                title={entry.title}
                subtitle={`${entry.section} · ${entry.subtitle}`}
                icon="tune"
                iconTone="accent"
                onPress={entry.onPress}
                showDivider={idx < matchingEntries.length - 1}
              />
            ))
          )}
        </SettingsSection>
      ) : (
        <>
          <SettingsSection
            title={t('الهوية والمخزون والحسابات', 'Identity, Warehouse & Vault')}
            description={t('البيانات الرسمية للفرع والمخزن والخزينة المعتمدين للعمليات اليومية', 'Official branch details, default warehouse, and default vault')}
            icon="storefront"
          >
            {canManageBranches ? (
              <SettingsNavigationRow
                title={t('بيانات الفرع والموقع والمخزن والخزينة', 'Branch Info, Location, Warehouse & Vault')}
                subtitle={t('تعديل الاسم، الكود، الهاتف، العنوان، والمخزن والخزينة الافتراضية', 'Edit name, code, phone, address, default warehouse & vault')}
                icon="edit"
                iconTone="info"
                onPress={() => navigation.navigate('BranchForm', { id })}
              />
            ) : null}
            <SettingsValueRow
              label={t('المخزن الافتراضي', 'Default Warehouse')}
              value={branch?.default_warehouse?.name ?? t('غير محدد', 'Not set')}
              tone={branch?.default_warehouse?.name ? 'neutral' : 'warning'}
            />
            <SettingsValueRow
              label={t('الخزينة الافتراضية', 'Default Vault')}
              value={branch?.default_vault?.name ?? t('غير محددة', 'Not set')}
              tone={branch?.default_vault?.name ? 'neutral' : 'warning'}
              showDivider={false}
            />
          </SettingsSection>

          <SettingsSection
            title={t('المبيعات والضرائب وطرق الدفع', 'Sales, Taxes & Payment Methods')}
            description={t('تُطبّق التعديلات على الفواتير الجديدة فقط ولا تغيّر الفواتير السابقة', 'Changes apply to new invoices only and never alter historical invoices')}
            icon="point-of-sale"
          >
            <SettingsNavigationRow
              title={t('الضرائب ورسوم الخدمة والخصومات', 'Taxes, Service Charge & Discounts')}
              subtitle={
                parsedSettings.tax_enabled
                  ? `${parsedSettings.tax_name} (${parsedSettings.tax_rate}%)`
                  : t('الضريبة غير مفعّلة', 'Tax disabled')
              }
              icon="percent"
              iconTone="accent"
              statusLabel={parsedSettings.tax_enabled ? t('مفعّلة', 'Enabled') : t('معطّلة', 'Disabled')}
              statusTone={parsedSettings.tax_enabled ? 'success' : 'neutral'}
              onPress={() => navigation.navigate('BranchPosSettings', { id })}
            />
            <SettingsNavigationRow
              title={t('طرق الدفع المقبولة وجاهزية الحسابات', 'Accepted Payments & Account Readiness')}
              subtitle={
                blockedPaymentMethods.length > 0
                  ? t(`${blockedPaymentMethods.length} طريقة تحتاج ربط حساب مالي`, `${blockedPaymentMethods.length} method(s) need linked account`)
                  : t('التحكم في النقدي والبطاقات والمحافظ والآجل', 'Manage cash, card, e-wallets, and credit')
              }
              icon="payments"
              iconTone={blockedPaymentMethods.length > 0 ? 'warning' : 'success'}
              statusLabel={blockedPaymentMethods.length > 0 ? t('تحتاج مراجعة', 'Needs review') : t('جاهز', 'Ready')}
              statusTone={blockedPaymentMethods.length > 0 ? 'warning' : 'success'}
              onPress={() => navigation.navigate('BranchPosSettings', { id })}
              showDivider={false}
            />
          </SettingsSection>

          {multiRegisterAdmin ? (
            <SettingsSection
              title={t('نقاط البيع والورديات', 'POS Registers & Shifts')}
              description={t('إدارة أجهزة الكاشير، الأدراج النقدية المستقلة، ووضع تشغيل الفرع', 'Manage registers, independent cash drawers, and branch mode')}
              icon="desktop-windows"
              badge={isMultiRegisterMode ? t('نقاط بيع مستقلة', 'Independent Registers') : t('درج مشترك', 'Shared Drawer')}
              badgeTone={isMultiRegisterMode ? 'success' : 'info'}
            >
              <SettingsNavigationRow
                title={t('نقاط البيع والأدراج النقدية', 'POS Registers & Cash Drawers')}
                subtitle={t('إضافة نقاط البيع، ربط الأجهزة، وإدارة حالة الأدراج', 'Add registers, bind devices, and manage drawer status')}
                icon="point-of-sale"
                iconTone="info"
                onPress={() =>
                  navigation.navigate('BranchRegisters', {
                    branchId: id,
                    branchName: branch?.name ?? undefined,
                  })
                }
              />
              {!isMultiRegisterMode ? (
                <SettingsNavigationRow
                  title={t('تفعيل نقاط البيع المستقلة', 'Enable Independent POS Registers')}
                  subtitle={t('معالج إرشادي للتحول من الدرج المشترك إلى درج مستقل لكل كاشير', 'Guided wizard to transition from shared drawer to per-cashier drawers')}
                  icon="upgrade"
                  iconTone="accent"
                  statusLabel={t('متاح للترقية', 'Upgrade available')}
                  statusTone="accent"
                  onPress={() =>
                    navigation.navigate('BranchMultiRegisterUpgrade', {
                      branchId: id,
                      branchName: branch?.name ?? undefined,
                    })
                  }
                  showDivider={false}
                />
              ) : (
                <SettingsNavigationRow
                  title={t('إعدادات وضع نقاط البيع المتقدمة', 'Switch POS Register Mode')}
                  subtitle={t('مراجعة الجاهزية وسجل التحولات بين أوضاع التشغيل', 'Check readiness and review mode transition history')}
                  icon="settings-applications"
                  iconTone="neutral"
                  onPress={() =>
                    navigation.navigate('BranchMultiRegisterCutover', {
                      branchId: id,
                      branchName: branch?.name ?? undefined,
                    })
                  }
                  showDivider={false}
                />
              )}
            </SettingsSection>
          ) : null}

          <SettingsSection
            title={t('الطباعة والإيصالات والمطبخ', 'Printing, Receipts & Kitchen')}
            description={t('تنسيق فاتورة العميل، طابعات الكاشير، وتوجيه تذاكر المطبخ', 'Customer receipt design, cashier printers, and kitchen ticket routing')}
            icon="print"
          >
            <SettingsNavigationRow
              title={t('مركز الطباعة والإيصالات', 'Printing & Receipts Hub')}
              subtitle={t(`طابعة الإيصال: ${printStatusLabel} · ${printSummary.printerCount} طابعة`, `Receipt printer: ${printStatusLabel} · ${printSummary.printerCount} printer(s)`)}
              icon="receipt-long"
              iconTone={printSummary.hasDefaultReceipt ? 'success' : 'warning'}
              statusLabel={printSummary.hasDefaultReceipt ? t('مكتمل', 'Complete') : t('ناقص', 'Incomplete')}
              statusTone={printSummary.hasDefaultReceipt ? 'success' : 'warning'}
              onPress={() => navigation.navigate('BranchPrintHub', { id })}
              showDivider={false}
            />
          </SettingsSection>

          {canManageDining || canQrOrdering ? (
            <SettingsSection
              title={t('عمليات المطعم والطلبات', 'Dining & QR Operations')}
              description={t('إعداد الصالات والطاولات واستقبال طلبات QR الخاصة بالفرع', 'Configure dining halls, tables, and branch QR ordering')}
              icon="restaurant"
            >
              {canManageDining ? (
                <SettingsNavigationRow
                  title={t('القاعات والطاولات', 'Dining Halls & Tables')}
                  subtitle={t(`${branch?.dining_tables_count ?? 0} طاولة مسجلة`, `${branch?.dining_tables_count ?? 0} registered tables`)}
                  icon="table-restaurant"
                  iconTone="info"
                  onPress={() => navigation.navigate('Dining')}
                  showDivider={canQrOrdering}
                />
              ) : null}
              {canQrOrdering ? (
                <SettingsNavigationRow
                  title={t('طلبات QR الواردة', 'Incoming QR Orders')}
                  subtitle={t('متابعة وقبول طلبات الطاولات عبر رمز QR', 'Track and accept incoming table QR orders')}
                  icon="qr-code-scanner"
                  iconTone="accent"
                  onPress={() => navigation.navigate('OrderingIncoming')}
                  showDivider={can('manage_ordering')}
                />
              ) : null}
              {canQrOrdering && can('manage_ordering') ? (
                <SettingsNavigationRow
                  title={t('إعدادات طلبات QR', 'QR Ordering Settings')}
                  subtitle={t('تهيئة تجربة الطلب الذاتي وتنبيهات القبول', 'Configure self-ordering experience and acceptance alerts')}
                  icon="tune"
                  iconTone="neutral"
                  onPress={() => navigation.navigate('OrderingSettings')}
                  showDivider={false}
                />
              ) : null}
            </SettingsSection>
          ) : null}
        </>
      )}
    </View>
  );

  const infoColumn = (
    <View style={styles.column}>
      {branchIdentityCard}
      {actionableAlerts}
      {branch ? (
        <SettingsSection title={t('بطاقة الفرع السريعة', 'Branch Quick Card')} icon="info-outline">
          <SettingsValueRow label={t('الموقع', 'Location')} value={branch.location ?? '—'} />
          <SettingsValueRow label={t('العنوان', 'Address')} value={branch.address ?? '—'} />
          <SettingsValueRow label={t('الهاتف', 'Phone')} value={branch.contact_info?.phone ?? branch.phone ?? '—'} />
          <SettingsValueRow label={t('البريد الإلكتروني', 'Email')} value={branch.contact_info?.email ?? branch.email ?? '—'} />
          <SettingsValueRow label={t('الموظفون المرتبطون', 'Assigned Staff')} value={String(branch.users_count ?? 0)} />
          <SettingsValueRow label={t('الطاولات', 'Tables')} value={String(branch.dining_tables_count ?? 0)} showDivider={false} />
        </SettingsSection>
      ) : null}
    </View>
  );

  return (
    <AppScreen
      title={t('إعدادات الفرع', 'Branch Settings')}
      subtitle={branch?.name ?? ''}
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {isTablet ? (
          <View style={styles.tabletGrid}>
            <View style={styles.tabletSide}>{infoColumn}</View>
            <View style={styles.tabletMain}>{settingsColumn}</View>
          </View>
        ) : (
          <View style={styles.phoneStack}>
            {branchIdentityCard}
            {actionableAlerts}
            {settingsColumn}
            {branch ? (
              <SettingsSection title={t('بطاقة الفرع السريعة', 'Branch Quick Card')} icon="info-outline">
                <SettingsValueRow label={t('الموقع', 'Location')} value={branch.location ?? '—'} />
                <SettingsValueRow label={t('الهاتف', 'Phone')} value={branch.contact_info?.phone ?? branch.phone ?? '—'} />
                <SettingsValueRow label={t('الموظفون المرتبطون', 'Assigned Staff')} value={String(branch.users_count ?? 0)} showDivider={false} />
              </SettingsSection>
            ) : null}
          </View>
        )}
      </ScrollView>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  tabletGrid: {
    ...flexRow,
    alignItems: 'flex-start',
    gap: spacing.lg,
  },
  tabletSide: {
    width: 340,
    flexShrink: 0,
  },
  tabletMain: {
    flex: 1,
    minWidth: 0,
  },
  phoneStack: {
    gap: spacing.md,
  },
  column: {
    gap: spacing.md,
  },
  heroCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  heroAccent: {
    height: 3.5,
    width: '100%',
  },
  heroBody: {
    padding: spacing.md + 2,
    gap: spacing.md,
  },
  heroTopRow: {
    ...flexRow,
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  heroTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  heroBadgeRow: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  heroPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  heroPillText: {
    fontFamily: fonts.bold,
    fontSize: 11,
  },
  codeText: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontFamily: fonts.extraBold,
    fontSize: 20,
    lineHeight: 27,
    ...textStart,
  },
  heroSubtitle: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    ...textStart,
  },
  activePosPill: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: radius.md,
  },
  activePosText: {
    color: '#6EE7B7',
    fontFamily: fonts.bold,
    fontSize: 12.5,
    ...textStart,
  },
});
