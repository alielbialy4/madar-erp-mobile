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
    ? 'نقاط بيع مستقلة (درج لكل كاشير)'
    : 'درج نقدي مشترك للفرع';

  const printStatusLabel = printSummary.loading
    ? 'جاري التحميل…'
    : printSummary.hasDefaultReceipt
      ? printSummary.defaultReceiptName
      : 'غير محددة';

  const searchEntries: SearchEntry[] = useMemo(
    () => [
      {
        id: 'general-identity',
        title: 'بيانات الفرع والموقع والتواصل',
        subtitle: 'اسم الفرع، الكود، الحالة، الهاتف، العنوان، والمخزن والخزينة الافتراضية',
        keywords: 'بيانات الفرع الاسم الكود الحالة رئيسي موقع عنوان هاتف بريد مخزن خزينة branch identity warehouse vault',
        section: 'الهوية والمخزون والحسابات',
        visible: canManageBranches,
        onPress: () => navigation.navigate('BranchForm', { id }),
      },
      {
        id: 'pos-tax-discount',
        title: 'الضرائب ورسوم الخدمة والخصومات',
        subtitle: 'نسبة الضريبة، شمولية الضريبة، رسوم الخدمة، وحد الخصم اليدوي للكاشير',
        keywords: 'ضريبة خدمة خصم كوبون نقطة البيع tax vat service charge discount coupon',
        section: 'المبيعات والضرائب وطرق الدفع',
        visible: true,
        onPress: () => navigation.navigate('BranchPosSettings', { id }),
      },
      {
        id: 'pos-payments',
        title: 'طرق الدفع وجاهزية الحسابات',
        subtitle:
          blockedPaymentMethods.length > 0
            ? `تنبيه: ${blockedPaymentMethods.join('، ')} بدون حساب مالي مؤهل`
            : 'تفعيل النقدي، البطاقة، المحافظ الإلكترونية، الآجل والتقسيط',
        keywords: 'دفع طرق الدفع نقدي بطاقة شبكة فيزا انستا باي تحويل بنكي محفظة آجل تقسيط payment cash card wallet credit',
        section: 'المبيعات والضرائب وطرق الدفع',
        visible: true,
        onPress: () => navigation.navigate('BranchPosSettings', { id }),
      },
      {
        id: 'registers-list',
        title: 'نقاط البيع والأدراج النقدية',
        subtitle: 'إضافة وتفعيل نقاط البيع، ربط الجهاز، ومتابعة حالة الأدراج والجلسات',
        keywords: 'نقاط البيع درج أدراج كاشير جلسة جهاز register drawer pos session',
        section: 'نقاط البيع والورديات',
        visible: multiRegisterAdmin,
        onPress: () =>
          navigation.navigate('BranchRegisters', {
            branchId: id,
            branchName: branch?.name ?? undefined,
          }),
      },
      {
        id: 'registers-upgrade',
        title: 'تفعيل نقاط البيع المستقلة',
        subtitle: 'معالج آمن للانتقال من الدرج المشترك إلى درج مستقل لكل نقطة بيع',
        keywords: 'تفعيل ترقية نقاط بيع مستقلة درج مشترك تحول upgrade multi register',
        section: 'نقاط البيع والورديات',
        visible: multiRegisterAdmin && !isMultiRegisterMode,
        onPress: () =>
          navigation.navigate('BranchMultiRegisterUpgrade', {
            branchId: id,
            branchName: branch?.name ?? undefined,
          }),
      },
      {
        id: 'registers-cutover',
        title: 'التحول المتقدم لوضع نقاط البيع',
        subtitle: 'فحص جاهزية الفرع وإدارة التحول بين أوضاع التشغيل',
        keywords: 'تحول وضع نقاط البيع جاهزية سجل التحولات cutover transition',
        section: 'نقاط البيع والورديات',
        visible: multiRegisterAdmin && isMultiRegisterMode,
        onPress: () =>
          navigation.navigate('BranchMultiRegisterCutover', {
            branchId: id,
            branchName: branch?.name ?? undefined,
          }),
      },
      {
        id: 'print-hub',
        title: 'الطابعات والإيصالات والمطبخ',
        subtitle: 'إعدادات الفاتورة، طابعة الكاشير، طابعات المطبخ وتوجيه الأصناف',
        keywords: 'طباعة إيصال فاتورة طابعة مطبخ باركود شعار خط printer receipt kitchen',
        section: 'الطباعة والإيصالات والمطبخ',
        visible: true,
        onPress: () => navigation.navigate('BranchPrintHub', { id }),
      },
      {
        id: 'dining-halls',
        title: 'القاعات والطاولات',
        subtitle: 'تنظيم صالات الطعام وإدارة الطاولات في هذا الفرع',
        keywords: 'قاعات صالات طاولات صالة dining halls tables',
        section: 'عمليات المطعم والطلبات',
        visible: canManageDining,
        onPress: () => navigation.navigate('Dining'),
      },
      {
        id: 'qr-incoming',
        title: 'طلبات QR الواردة',
        subtitle: 'استقبال ومراجعة طلبات العملاء عبر رمز الطاولة',
        keywords: 'طلبات QR طاولة باركود واردة ordering incoming',
        section: 'عمليات المطعم والطلبات',
        visible: canQrOrdering,
        onPress: () => navigation.navigate('OrderingIncoming'),
      },
      {
        id: 'qr-settings',
        title: 'إعدادات طلبات QR',
        subtitle: 'تفعيل قائمة الطلب الذاتي وقواعد استقبال الطلبات',
        keywords: 'إعدادات طلبات QR قائمة طلب ذاتي ordering settings',
        section: 'عمليات المطعم والطلبات',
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
                  {isInactive ? 'غير نشط' : 'فرع نشط'}
                </AppText>
              </View>
              {branch?.is_main ? (
                <View style={[styles.heroPill, { backgroundColor: 'rgba(232,85,46,0.22)' }]}>
                  <AppText style={[styles.heroPillText, { color: '#FDBA74' }]}>الفرع الرئيسي</AppText>
                </View>
              ) : null}
              {branch?.code ? (
                <AppText style={[styles.codeText, { color: c.iceSilver }]}>{branch.code}</AppText>
              ) : null}
            </View>
            <AppText style={styles.heroTitle}>{branch?.name ?? 'إعدادات الفرع'}</AppText>
            <AppText style={[styles.heroSubtitle, { color: c.iceSilver }]}>{registerModeLabel}</AppText>
          </View>
        </View>

        {!isActivePos ? (
          <AppButton
            title="تفعيل كفرع العمل الحالي في نقطة البيع"
            variant="primary"
            onPress={() => void switchBranch(id)}
          />
        ) : (
          <View style={[styles.activePosPill, { backgroundColor: c.elevatedNavy }]}>
            <AppText style={styles.activePosText}>✓ هذا هو الفرع النشط حالياً في نقطة البيع</AppText>
          </View>
        )}
      </View>
    </View>
  );

  const actionableAlerts = (
    <>
      {!printSummary.loading && !printSummary.hasDefaultReceipt ? (
        <SettingsStatusBanner
          title="لم تُحدَّد طابعة إيصالات لهذا الفرع"
          message="حدد طابعة الفواتير وسلوك الطباعة التلقائية حتى تصدر الإيصالات بشكل منتظم بعد البيع."
          tone="warning"
          actionLabel="إعداد الطباعة"
          onAction={() => navigation.navigate('BranchPrintHub', { id })}
        />
      ) : null}
      {blockedPaymentMethods.length > 0 ? (
        <SettingsStatusBanner
          title="طرق دفع مفعّلة بدون حساب مالي مرتبط"
          message={`الطرق التالية مفعّلة ولكن لا يوجد لها حساب مالي مؤهل في هذا الفرع: ${blockedPaymentMethods.join('، ')}.`}
          tone="warning"
          actionLabel="مراجعة طرق الدفع"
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
        placeholder="ابحث في الإعدادات (ضريبة، خصم، دفع، طابعة، درج...)"
      />

      {normalizedQuery ? (
        <SettingsSection
          title="نتائج البحث"
          icon="search"
          badge={`${matchingEntries.length}`}
          badgeTone={matchingEntries.length > 0 ? 'accent' : 'neutral'}
        >
          {matchingEntries.length === 0 ? (
            <SettingsValueRow
              label="لا توجد إعدادات مطابقة"
              value="جرّب كلمة أخرى"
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
            title="الهوية والمخزون والحسابات"
            description="البيانات الرسمية للفرع والمخزن والخزينة المعتمدين للعمليات اليومية"
            icon="storefront"
          >
            {canManageBranches ? (
              <SettingsNavigationRow
                title="بيانات الفرع والموقع والمخزن والخزينة"
                subtitle="تعديل الاسم، الكود، الهاتف، العنوان، والمخزن والخزينة الافتراضية"
                icon="edit"
                iconTone="info"
                onPress={() => navigation.navigate('BranchForm', { id })}
              />
            ) : null}
            <SettingsValueRow
              label="المخزن الافتراضي"
              value={branch?.default_warehouse?.name ?? 'غير محدد'}
              tone={branch?.default_warehouse?.name ? 'neutral' : 'warning'}
            />
            <SettingsValueRow
              label="الخزينة الافتراضية"
              value={branch?.default_vault?.name ?? 'غير محددة'}
              tone={branch?.default_vault?.name ? 'neutral' : 'warning'}
              showDivider={false}
            />
          </SettingsSection>

          <SettingsSection
            title="المبيعات والضرائب وطرق الدفع"
            description="تُطبّق التعديلات على الفواتير الجديدة فقط ولا تغيّر الفواتير السابقة"
            icon="point-of-sale"
          >
            <SettingsNavigationRow
              title="الضرائب ورسوم الخدمة والخصومات"
              subtitle={
                parsedSettings.tax_enabled
                  ? `${parsedSettings.tax_name} (${parsedSettings.tax_rate}%)`
                  : 'الضريبة غير مفعّلة'
              }
              icon="percent"
              iconTone="accent"
              statusLabel={parsedSettings.tax_enabled ? 'مفعّلة' : 'معطّلة'}
              statusTone={parsedSettings.tax_enabled ? 'success' : 'neutral'}
              onPress={() => navigation.navigate('BranchPosSettings', { id })}
            />
            <SettingsNavigationRow
              title="طرق الدفع المقبولة وجاهزية الحسابات"
              subtitle={
                blockedPaymentMethods.length > 0
                  ? `${blockedPaymentMethods.length} طريقة تحتاج ربط حساب مالي`
                  : 'التحكم في النقدي والبطاقات والمحافظ والآجل'
              }
              icon="payments"
              iconTone={blockedPaymentMethods.length > 0 ? 'warning' : 'success'}
              statusLabel={blockedPaymentMethods.length > 0 ? 'تحتاج مراجعة' : 'جاهز'}
              statusTone={blockedPaymentMethods.length > 0 ? 'warning' : 'success'}
              onPress={() => navigation.navigate('BranchPosSettings', { id })}
              showDivider={false}
            />
          </SettingsSection>

          {multiRegisterAdmin ? (
            <SettingsSection
              title="نقاط البيع والورديات"
              description="إدارة أجهزة الكاشير، الأدراج النقدية المستقلة، ووضع تشغيل الفرع"
              icon="desktop-windows"
              badge={isMultiRegisterMode ? 'نقاط بيع مستقلة' : 'درج مشترك'}
              badgeTone={isMultiRegisterMode ? 'success' : 'info'}
            >
              <SettingsNavigationRow
                title="نقاط البيع والأدراج النقدية"
                subtitle="إضافة نقاط البيع، ربط الأجهزة، وإدارة حالة الأدراج"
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
                  title="تفعيل نقاط البيع المستقلة"
                  subtitle="معالج إرشادي للتحول من الدرج المشترك إلى درج مستقل لكل كاشير"
                  icon="upgrade"
                  iconTone="accent"
                  statusLabel="متاح للترقية"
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
                  title="إعدادات وضع نقاط البيع المتقدمة"
                  subtitle="مراجعة الجاهزية وسجل التحولات بين أوضاع التشغيل"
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
            title="الطباعة والإيصالات والمطبخ"
            description="تنسيق فاتورة العميل، طابعات الكاشير، وتوجيه تذاكر المطبخ"
            icon="print"
          >
            <SettingsNavigationRow
              title="مركز الطباعة والإيصالات"
              subtitle={`طابعة الإيصال: ${printStatusLabel} · ${printSummary.printerCount} طابعة`}
              icon="receipt-long"
              iconTone={printSummary.hasDefaultReceipt ? 'success' : 'warning'}
              statusLabel={printSummary.hasDefaultReceipt ? 'مكتمل' : 'ناقص'}
              statusTone={printSummary.hasDefaultReceipt ? 'success' : 'warning'}
              onPress={() => navigation.navigate('BranchPrintHub', { id })}
              showDivider={false}
            />
          </SettingsSection>

          {canManageDining || canQrOrdering ? (
            <SettingsSection
              title="عمليات المطعم والطلبات"
              description="إعداد الصالات والطاولات واستقبال طلبات QR الخاصة بالفرع"
              icon="restaurant"
            >
              {canManageDining ? (
                <SettingsNavigationRow
                  title="القاعات والطاولات"
                  subtitle={`${branch?.dining_tables_count ?? 0} طاولة مسجلة`}
                  icon="table-restaurant"
                  iconTone="info"
                  onPress={() => navigation.navigate('Dining')}
                  showDivider={canQrOrdering}
                />
              ) : null}
              {canQrOrdering ? (
                <SettingsNavigationRow
                  title="طلبات QR الواردة"
                  subtitle="متابعة وقبول طلبات الطاولات عبر رمز QR"
                  icon="qr-code-scanner"
                  iconTone="accent"
                  onPress={() => navigation.navigate('OrderingIncoming')}
                  showDivider={can('manage_ordering')}
                />
              ) : null}
              {canQrOrdering && can('manage_ordering') ? (
                <SettingsNavigationRow
                  title="إعدادات طلبات QR"
                  subtitle="تهيئة تجربة الطلب الذاتي وتنبيهات القبول"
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
        <SettingsSection title="بطاقة الفرع السريعة" icon="info-outline">
          <SettingsValueRow label="الموقع" value={branch.location ?? '—'} />
          <SettingsValueRow label="العنوان" value={branch.address ?? '—'} />
          <SettingsValueRow label="الهاتف" value={branch.contact_info?.phone ?? branch.phone ?? '—'} />
          <SettingsValueRow label="البريد الإلكتروني" value={branch.contact_info?.email ?? branch.email ?? '—'} />
          <SettingsValueRow label="الموظفون المرتبطون" value={String(branch.users_count ?? 0)} />
          <SettingsValueRow label="الطاولات" value={String(branch.dining_tables_count ?? 0)} showDivider={false} />
        </SettingsSection>
      ) : null}
    </View>
  );

  return (
    <AppScreen
      title="إعدادات الفرع"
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
              <SettingsSection title="بطاقة الفرع السريعة" icon="info-outline">
                <SettingsValueRow label="الموقع" value={branch.location ?? '—'} />
                <SettingsValueRow label="الهاتف" value={branch.contact_info?.phone ?? branch.phone ?? '—'} />
                <SettingsValueRow label="الموظفون المرتبطون" value={String(branch.users_count ?? 0)} showDivider={false} />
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
