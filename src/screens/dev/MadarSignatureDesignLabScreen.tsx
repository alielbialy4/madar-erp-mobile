import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppBottomSheet, AppScreen, ModuleHeader } from '@/components/layout';
import {
  AppAmountInput,
  AppBadge,
  AppButton,
  AppCard,
  AppCheckbox,
  AppChip,
  AppDatePicker,
  AppDateRangePicker,
  AppDecimalValueInput,
  AppIcon,
  AppIconButton,
  AppInput,
  AppPasswordInput,
  AppPicker,
  AppQuantityStepper,
  AppSearchField,
  AppSectionHeader,
  AppSegmentedControl,
  AppSwitch,
  AppTabs,
  AppText,
  AppTimePicker,
  ModuleCard,
  SignatureCard,
} from '@/components/ui';
import {
  AppBanner,
  AppEmptyState,
  AppErrorState,
  AppInlineAlert,
  AppSkeletonDashboard,
  AppSkeletonKpiRow,
  AppSkeletonPosCatalog,
  useAppDialog,
  useToast,
} from '@/components/feedback';
import {
  DenseRow,
  EntityRow,
  FinancialRow,
  FinancialValue,
  MadarSurface,
  MetricBlock,
  OperationalRow,
} from '@/components/madar';
import { DashboardDonutChart } from '@/components/dashboard/DashboardDonutChart';
import { RevenueTrendChart } from '@/components/dashboard/RevenueTrendChart';
import { EclipseHaloDesignLabSection } from '@/components/dev/EclipseHaloDesignLabSection';
import { useColors } from '@/hooks/useColors';
import { useThemeStore } from '@/store/themeStore';
import { useReducedMotion, useReducedMotionStore } from '@/hooks/useReducedMotion';
import { useLocaleStore } from '@/store/localeStore';
import { fonts } from '@/constants/fonts';
import { iconSizes } from '@/constants/iconMap';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { textStyle } from '@/constants/textStyles';
import { typography } from '@/constants/typography';
import { todayLocalDateString } from '@/utils/dateLocal';

type LabSection = 'all' | 'navigation' | 'tokens' | 'actions' | 'forms' | 'overlays' | 'operations';
type PreviewFrame = 'adaptive' | 'phone' | 'tablet';

const SAMPLE_TREND_DAYS = [
  '2026-12-05',
  '2026-12-06',
  '2026-12-07',
  '2026-12-08',
  '2026-12-09',
  '2026-12-10',
  '2026-12-11',
];
const SAMPLE_TREND_VALUES = [14250, 16800, 15120, 19400, 22850, 21100, 25640];

export function MadarSignatureDesignLabScreen({ navigation }: { navigation: { goBack?: () => void } }) {
  const c = useColors();
  const toast = useToast();
  const dialog = useAppDialog();
  const { width } = useWindowDimensions();
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);
  const language = useLocaleStore((s) => s.language);
  const setLanguage = useLocaleStore((s) => s.setLanguage);
  const reducedMotion = useReducedMotion();
  const motionOverride = useReducedMotionStore((s) => s.override);
  const setMotionOverride = useReducedMotionStore((s) => s.setOverride);

  const [section, setSection] = useState<LabSection>('all');
  const [previewFrame, setPreviewFrame] = useState<PreviewFrame>('adaptive');
  const [simLoading, setSimLoading] = useState(false);
  const [selectedCardId, setSelectedCardId] = useState<'cash' | 'card' | 'wallet'>('cash');
  const [productName, setProductName] = useState('برجر سيجنتشر مدخن');
  const [pinCode, setPinCode] = useState('2580');
  const [priceValue, setPriceValue] = useState('185.00');
  const [recipeQty, setRecipeQty] = useState<number | null>(0.25);
  const [cartQty, setCartQty] = useState(2);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBranch, setSelectedBranch] = useState<string | null>('br-main');
  const [singleDate, setSingleDate] = useState(() => todayLocalDateString());
  const [rangeFrom, setRangeFrom] = useState('2026-12-01');
  const [rangeTo, setRangeTo] = useState(() => todayLocalDateString());
  const [shiftTime, setShiftTime] = useState('09:30');
  const [autoPrint, setAutoPrint] = useState(true);
  const [taxInclusive, setTaxInclusive] = useState(true);
  const [partialCheck, setPartialCheck] = useState(false);
  const [orderType, setOrderType] = useState('dine_in');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [showSkeletonPreview, setShowSkeletonPreview] = useState(false);
  const [ticketState, setTicketState] = useState<'preparing' | 'ready'>('preparing');

  if (!__DEV__) {
    return null;
  }

  const containerMaxWidth =
    previewFrame === 'phone' ? 390 : previewFrame === 'tablet' ? 960 : Math.min(1180, width);
  const twoCol = (previewFrame === 'tablet' || (previewFrame === 'adaptive' && width >= 760));

  const showSection = (target: Exclude<LabSection, 'all'>) => section === 'all' || section === target;

  const swatches: { name: string; color: string; fg: string }[] = [
    { name: 'Deep Navy Primary', color: c.darkNavy, fg: c.onPrimary },
    { name: 'Royal Blue Accent', color: c.accent, fg: c.onPrimary },
    { name: 'Ice Blue Tint', color: c.iceBlue, fg: c.darkNavy },
    { name: 'Canvas', color: c.canvas, fg: c.text },
    { name: 'Primary Surface', color: c.surface, fg: c.text },
    { name: 'Secondary Action', color: c.actionSecondaryBg, fg: c.actionSecondaryFg },
    { name: 'Inflow / Success', color: c.financialInflow, fg: c.onPrimary },
    { name: 'Outflow / Danger', color: c.financialOutflow, fg: c.onPrimary },
  ];

  return (
    <AppScreen title="MADAR SIGNATURE — Design Lab" noHeader scroll={false} contentStyle={{ padding: 0 }}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { backgroundColor: c.canvas }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.frame, { maxWidth: containerMaxWidth }]}>
          <ModuleHeader
            eyebrow="DEV-ONLY INTERACTIVE SYSTEM"
            title="MADAR SIGNATURE Design Lab"
            subtitle="المختبر التفاعلي الحي للمكونات المشتركة، الألوان الدلالية، الحركة، والأدوات التشغيلية والمالية."
            onBack={navigation.goBack}
            compact
          />

          {/* Live Environment Controls */}
          <AppCard variant="elevated">
            <View style={styles.controlsGrid}>
              <View style={styles.controlCol}>
                <AppText style={[styles.controlCaption, { color: c.textMuted }]}>Theme / المظهر</AppText>
                <AppSegmentedControl
                  value={theme}
                  onChange={(v) => setTheme(v as 'light' | 'dark')}
                  options={[
                    { label: 'Light / فاتح', value: 'light' },
                    { label: 'Dark / داكن', value: 'dark' },
                  ]}
                />
              </View>
              <View style={styles.controlCol}>
                <AppText style={[styles.controlCaption, { color: c.textMuted }]}>Language / اللغة</AppText>
                <AppSegmentedControl
                  value={language}
                  onChange={(v) => { void setLanguage(v as 'ar' | 'en' | 'fr'); }}
                  options={[
                    { label: 'العربية', value: 'ar' },
                    { label: 'English', value: 'en' },
                    { label: 'Français', value: 'fr' },
                  ]}
                />
              </View>
              <View style={styles.controlCol}>
                <AppText style={[styles.controlCaption, { color: c.textMuted }]}>Motion / الحركة</AppText>
                <AppSegmentedControl
                  value={motionOverride === true ? 'reduced' : 'normal'}
                  onChange={(v) => setMotionOverride(v === 'reduced' ? true : false)}
                  options={[
                    { label: 'Spring UI', value: 'normal' },
                    { label: 'Reduced', value: 'reduced' },
                  ]}
                />
              </View>
              <View style={styles.controlCol}>
                <AppText style={[styles.controlCaption, { color: c.textMuted }]}>Viewport / الإطار</AppText>
                <AppSegmentedControl
                  value={previewFrame}
                  onChange={(v) => setPreviewFrame(v as PreviewFrame)}
                  options={[
                    { label: 'Auto', value: 'adaptive' },
                    { label: '390pt', value: 'phone' },
                    { label: '960pt', value: 'tablet' },
                  ]}
                />
              </View>
            </View>
          </AppCard>

          {/* §11 Direction Evaluation & Selected MADAR SIGNATURE Lock-In */}
          <SignatureCard
            eyebrow="SELECTED DIRECTION — MADAR SIGNATURE"
            title="اتجاه الهوية المعتمد: دقة مالية ودفء تشغيلي"
            subtitle="تمت مقارنة 3 اتجاهات داخل المختبر واختيار MADAR SIGNATURE: أرضية دافئة مريحة للورديات الطويلة، ارتكاز كحلي عميق للفوتر والـ Rail، أزرار ممتلئة واضحة، وأرقام Inter مجدولة."
            headerRight={<AppBadge label={reducedMotion ? 'Reduced Motion' : 'Active'} tone="info" solid />}
          >
            <View style={styles.directionBadges}>
              <AppBadge label="Quranify Craftsmanship" tone="default" dot />
              <AppBadge label="Square POS Speed" tone="success" dot />
              <AppBadge label="Stripe Tabular Clarity" tone="info" dot />
            </View>
          </SignatureCard>

          {/* Section Filter Tabs */}
          <AppTabs
            activeKey={section}
            onChange={(v) => setSection(v as LabSection)}
            tabs={[
              { key: 'all', label: 'الكل' },
              { key: 'navigation', label: 'Eclipse Halo X' },
              { key: 'tokens', label: 'الألوان والخطوط' },
              { key: 'actions', label: 'الأزرار والبطاقات' },
              { key: 'forms', label: 'النماذج والتقويم' },
              { key: 'overlays', label: 'النوافذ والحالات' },
              { key: 'operations', label: 'المالية و POS' },
            ]}
          />

          {/* 0. MADAR ECLIPSE HALO X — NAVIGATION PROTOTYPES */}
          {showSection('navigation') ? (
            <EclipseHaloDesignLabSection
              c={c}
              isDark={theme === 'dark'}
              language={language.startsWith('fr') ? 'fr' : language.startsWith('en') ? 'en' : 'ar'}
              reducedMotion={reducedMotion}
              availableWidth={containerMaxWidth}
            />
          ) : null}

          {/* 1. TOKENS: COLORS, TYPOGRAPHY, ICONS */}
          {showSection('tokens') ? (
            <View style={styles.sectionBlock}>
              <AppSectionHeader title="1. نظام الألوان الدلالي (Semantic Color System)" />
              <View style={styles.swatchGrid}>
                {swatches.map((sw) => (
                  <View
                    key={sw.name}
                    style={[
                      styles.swatchCard,
                      { backgroundColor: sw.color, borderColor: c.border },
                    ]}
                  >
                    <AppText translate={false} style={[styles.swatchLabel, { color: sw.fg }]}>
                      {sw.name}
                    </AppText>
                  </View>
                ))}
              </View>

              <AppSectionHeader title="2. نظام الخطوط المزدوج (Tajawal Prose + Inter Tabular Figures)" />
              <AppCard>
                <View style={{ gap: spacing.sm }}>
                  <AppText style={[textStyle('display'), { color: c.text }]}>
                    إجمالي المبيعات الصافية
                  </AppText>
                  <FinancialValue amount={148920.75} currency="ج.م" level="hero" align="start" />
                  <AppText style={[textStyle('sectionTitle'), { color: c.text }]}>
                    عنوان قسم رئيسي — Section Title (18pt Bold)
                  </AppText>
                  <AppText style={[textStyle('body'), { color: c.textSecondary }]}>
                    نص تشغيلي واضح ومقروء باللغتين العربية والإنجليزية مع ارتفاع سطر مريح يمنع أي اقتصاص للحروف أو التشكيل.
                  </AppText>
                  <View style={{ ...flexRow, gap: spacing.md, flexWrap: 'wrap' }}>
                    <AppBadge label="مكتمل" tone="success" dot />
                    <AppBadge label="قيد التحضير" tone="warning" dot />
                    <AppBadge label="مرتجع جزئي" tone="danger" dot />
                    <AppBadge label="مزامنة نشطة" tone="info" solid />
                  </View>
                </View>
              </AppCard>

              <AppSectionHeader title="3. أيقونات Phosphor الموحدة (Unified Phosphor Iconography)" />
              <AppCard>
                <View style={styles.iconShowcaseRow}>
                  {[
                    { icon: 'home', label: 'Home' },
                    { icon: 'point-of-sale', label: 'POS' },
                    { icon: 'receipt-long', label: 'Sales' },
                    { icon: 'inventory-2', label: 'Catalog' },
                    { icon: 'warehouse', label: 'Stock' },
                    { icon: 'account-balance', label: 'Finance' },
                    { icon: 'restaurant', label: 'Dining' },
                    { icon: 'soup-kitchen', label: 'Kitchen' },
                    { icon: 'delivery-dining', label: 'Delivery' },
                    { icon: 'print', label: 'Print' },
                    { icon: 'calendar-month', label: 'Dates' },
                    { icon: 'wifi-off', label: 'Offline' },
                  ].map((item) => (
                    <View key={item.icon} style={[styles.iconTile, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
                      <AppIcon name={item.icon} size={iconSizes.lg} color={c.accent} weight="duotone" />
                      <AppText translate={false} style={{ fontSize: 10, color: c.textMuted, fontFamily: fonts.bold }}>
                        {item.label}
                      </AppText>
                    </View>
                  ))}
                </View>
              </AppCard>
            </View>
          ) : null}

          {/* 2. SOLID BUTTONS & CARD FAMILY */}
          {showSection('actions') ? (
            <View style={styles.sectionBlock}>
              <AppSectionHeader title="4. نظام الأزرار الممتلئة (Solid Button Hierarchy & Zero-Jump Loading)" />
              <AppCard>
                <View style={{ gap: spacing.md }}>
                  <View style={styles.buttonRow}>
                    <AppButton
                      title="إتمام البيع (Primary)"
                      variant="primary"
                      loading={simLoading}
                      icon={<AppIcon name="check" size={17} color={c.primaryForeground} weight="bold" />}
                      onPress={() => toast.success('تم تنفيذ الإجراء الأساسي')}
                    />
                    <AppButton
                      title="إجراء مميز (Accent)"
                      variant="accent"
                      loading={simLoading}
                      onPress={() => toast.show('تم الضغط على زر Accent', 'info')}
                    />
                    <AppButton
                      title="إجراء ثانوي ممتلئ (Secondary)"
                      variant="secondary"
                      loading={simLoading}
                      onPress={() => toast.show('زر ثانوي ممتلئ وواضح', 'info')}
                    />
                  </View>
                  <View style={styles.buttonRow}>
                    <AppButton
                      title="تحصيل ناجح (Success)"
                      variant="success"
                      size="sm"
                      onPress={() => toast.success('تم التحصيل')}
                    />
                    <AppButton
                      title="استرداد / حذف (Danger)"
                      variant="danger"
                      size="sm"
                      onPress={() => toast.error('تنبيه إجراء حساس')}
                    />
                    <AppButton
                      title={simLoading ? 'إيقاف اختبار التحميل' : 'اختبار ثبات العرض أثناء التحميل'}
                      variant="outline"
                      size="sm"
                      onPress={() => setSimLoading((v) => !v)}
                    />
                    <AppIconButton
                      icon="print"
                      variant="solidPrimary"
                      accessibilityLabel="Print preview"
                      onPress={() => toast.show('معاينة الطباعة جاهزة', 'info')}
                    />
                  </View>
                </View>
              </AppCard>

              <AppSectionHeader title="5. عائلة البطاقات التفاعلية والقابلة للاختيار (Card Family)" />
              <View style={twoCol ? styles.twoColRow : styles.stackCol}>
                <AppCard
                  variant="selectable"
                  selected={selectedCardId === 'cash'}
                  onPress={() => setSelectedCardId('cash')}
                  style={{ flex: 1 }}
                >
                  <AppText style={{ fontFamily: fonts.bold, fontSize: typography.cardTitle, color: c.text }}>
                    نقدي — الخزينة الرئيسية
                  </AppText>
                  <AppText style={{ color: c.textMuted, fontSize: typography.small }}>
                    تسوية فورية في درج الكاشير النشط
                  </AppText>
                </AppCard>
                <AppCard
                  variant="selectable"
                  selected={selectedCardId === 'card'}
                  onPress={() => setSelectedCardId('card')}
                  style={{ flex: 1 }}
                >
                  <AppText style={{ fontFamily: fonts.bold, fontSize: typography.cardTitle, color: c.text }}>
                    بطاقة بنكية / مدى / فيزا
                  </AppText>
                  <AppText style={{ color: c.textMuted, fontSize: typography.small }}>
                    إيداع مباشر في حساب نقاط البيع البنكي
                  </AppText>
                </AppCard>
                <AppCard
                  variant="selectable"
                  selected={selectedCardId === 'wallet'}
                  onPress={() => setSelectedCardId('wallet')}
                  style={{ flex: 1 }}
                >
                  <AppText style={{ fontFamily: fonts.bold, fontSize: typography.cardTitle, color: c.text }}>
                    محفظة إلكترونية / InstaPay
                  </AppText>
                  <AppText style={{ color: c.textMuted, fontSize: typography.small }}>
                    تحويل رقمي موثق برقم مرجعي
                  </AppText>
                </AppCard>
              </View>

              <View style={twoCol ? styles.twoColRow : styles.stackCol}>
                <View style={{ flex: 1 }}>
                  <ModuleCard
                    title="إدارة المخزون والمستودعات"
                    subtitle="أرصدة لحظية، تحويلات، وجرد فعلي"
                    icon={<AppIcon name="warehouse" size={20} color={c.accent} weight="duotone" />}
                    badge="5 مستودعات"
                    onPress={() => toast.show('بطاقة وحدة المخزون', 'info')}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <ModuleCard
                    title="التقارير المالية الموحدة"
                    subtitle="الأرباح والخسائر، التدفقات، والضرائب"
                    icon={<AppIcon name="assessment" size={20} color={c.success} weight="duotone" />}
                    badge="محدث"
                    badgeTone="success"
                    onPress={() => toast.show('بطاقة وحدة التقارير', 'info')}
                  />
                </View>
              </View>
            </View>
          ) : null}

          {/* 3. FORMS, MONEY, STEPPERS, PICKERS, CALENDARS */}
          {showSection('forms') ? (
            <View style={styles.sectionBlock}>
              <AppSectionHeader title="6. حقول الإدخال، المبالغ، الكميات، والتقويم (Inputs & World-Class Calendars)" />
              <AppCard>
                <View style={{ gap: spacing.md }}>
                  <AppSearchField
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder="ابحث بالاسم أو الباركود أو رقم الفاتورة..."
                  />

                  <View style={twoCol ? styles.twoColRow : styles.stackCol}>
                    <View style={{ flex: 1 }}>
                      <AppInput
                        label="اسم الصنف"
                        required
                        value={productName}
                        onChangeText={setProductName}
                        helperText="يظهر في شاشة الكاشير والفاتورة الضريبية"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppPasswordInput
                        label="رمز المشرف السريع (PIN)"
                        value={pinCode}
                        onChangeText={setPinCode}
                      />
                    </View>
                  </View>

                  <View style={twoCol ? styles.twoColRow : styles.stackCol}>
                    <View style={{ flex: 1 }}>
                      <AppAmountInput
                        label="سعر البيع"
                        required
                        value={priceValue}
                        onChangeText={setPriceValue}
                        currency="ج.م"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppDecimalValueInput
                        label="كمية الهدر / الوصفة"
                        value={recipeQty}
                        onChangeValue={setRecipeQty}
                        unitLabel="كجم"
                      />
                    </View>
                  </View>

                  <View style={twoCol ? styles.twoColRow : styles.stackCol}>
                    <View style={{ flex: 1 }}>
                      <AppPicker
                        label="الفرع التشغيلي"
                        required
                        searchable
                        clearable
                        value={selectedBranch}
                        onChange={setSelectedBranch}
                        options={[
                          { value: 'br-main', label: 'الفرع الرئيسي — مدينة نصر', subtitle: '3 صناديق كاشير نشطة', meta: 'BR-01', icon: 'store' },
                          { value: 'br-zayed', label: 'فرع الشيخ زايد', subtitle: 'صندوقان + مطبخ مركزي', meta: 'BR-02', icon: 'store' },
                          { value: 'br-maadi', label: 'فرع المعادي كورنيش', subtitle: 'توصيل وصالة طعام', meta: 'BR-03', icon: 'store' },
                        ]}
                      />
                    </View>
                    <View style={{ flex: 1, justifyContent: 'space-between', gap: spacing.xs }}>
                      <AppText style={{ fontFamily: fonts.bold, fontSize: typography.controlLabel, color: c.text, ...textStart }}>
                        عداد الكمية السريع (POS Stepper)
                      </AppText>
                      <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between' }}>
                        <AppQuantityStepper value={cartQty} onChange={setCartQty} min={0} max={99} />
                        <FinancialValue amount={cartQty * (Number(priceValue) || 0)} currency="ج.م" level="large" />
                      </View>
                    </View>
                  </View>

                  <View style={twoCol ? styles.twoColRow : styles.stackCol}>
                    <View style={{ flex: 1 }}>
                      <AppDatePicker
                        label="تاريخ التوريد"
                        value={singleDate}
                        onChange={setSingleDate}
                        clearable
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppTimePicker
                        label="موعد فتح الوردية"
                        value={shiftTime}
                        onChange={setShiftTime}
                      />
                    </View>
                  </View>

                  <AppDateRangePicker
                    title="نطاق التقرير المالي (Date Range Ribbon)"
                    fromDate={rangeFrom}
                    toDate={rangeTo}
                    onApplyRange={(from, to) => {
                      setRangeFrom(from);
                      setRangeTo(to);
                    }}
                    onChangeFrom={setRangeFrom}
                    onChangeTo={setRangeTo}
                    includeAllTimePreset
                  />

                  <AppSegmentedControl
                    value={orderType}
                    onChange={setOrderType}
                    options={[
                      { value: 'dine_in', label: 'صالة طعام' },
                      { value: 'takeaway', label: 'تيك أواي' },
                      { value: 'delivery', label: 'توصيل' },
                    ]}
                  />

                  <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs + 2 }}>
                    <AppChip label="الكل (24)" active onPress={() => {}} />
                    <AppChip label="برجر مشوي" active={false} onPress={() => {}} />
                    <AppChip label="مشروبات باردة" active={false} onPress={() => {}} />
                    <AppChip label="إضافات خاصة" active={false} onPress={() => {}} />
                  </View>

                  <View style={{ gap: spacing.sm }}>
                    <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <AppText style={{ fontFamily: fonts.bold, fontSize: typography.body, color: c.text, ...textStart }}>
                          طباعة إيصال المطبخ تلقائيًا عند الإرسال
                        </AppText>
                        <AppText style={{ fontSize: typography.caption, color: c.textMuted, ...textStart }}>
                          يوجه الأصناف حسب محطات التحضير المربوطة بالفرع
                        </AppText>
                      </View>
                      <AppSwitch
                        value={autoPrint}
                        onValueChange={setAutoPrint}
                        accessibilityLabel="طباعة إيصال المطبخ تلقائيًا عند الإرسال"
                      />
                    </View>
                    <AppCheckbox
                      checked={taxInclusive}
                      onChange={setTaxInclusive}
                      label="السعر شامل ضريبة القيمة المضافة (14%)"
                      hint="يحسب صافي الإيراد والضريبة تلقائيًا دون تقريب خاطئ"
                    />
                    <AppCheckbox
                      checked={partialCheck}
                      indeterminate={!partialCheck}
                      onChange={setPartialCheck}
                      label="تحديد جزئي للفروع (حالة Indeterminate)"
                    />
                  </View>
                </View>
              </AppCard>
            </View>
          ) : null}

          {/* 4. OVERLAYS, SKELETONS, EMPTY/ERROR/OFFLINE STATES */}
          {showSection('overlays') ? (
            <View style={styles.sectionBlock}>
              <AppSectionHeader title="7. النوافذ السفلية، الحوارات، التنبيهات، والهياكل العظمية (Sheets, Dialogs & States)" />
              <AppCard>
                <View style={styles.buttonRow}>
                  <AppButton
                    title="فتح نافذة سفلية (Bottom Sheet)"
                    variant="primary"
                    size="sm"
                    onPress={() => setSheetOpen(true)}
                  />
                  <AppButton
                    title="حوار تأكيد (Confirm Dialog)"
                    variant="secondary"
                    size="sm"
                    onPress={() => {
                      void dialog.confirm({
                        title: 'اعتماد تسوية الخزينة',
                        message: 'سيتم ترحيل رصيد الإغلاق الفعلي إلى الخزينة الرئيسية وتوثيق القيد المحاسبي.',
                        confirmLabel: 'اعتماد التسوية',
                        cancelLabel: 'مراجعة',
                      });
                    }}
                  />
                  <AppButton
                    title="حوار حذف حساس"
                    variant="danger"
                    size="sm"
                    onPress={() => {
                      void dialog.confirm({
                        title: 'إلغاء المسودة المؤقتة',
                        message: 'لن يؤثر هذا الإجراء على الفواتير المعتمدة في الخادم.',
                        confirmLabel: 'تأكيد الإلغاء',
                        cancelLabel: 'تراجع',
                        destructive: true,
                      });
                    }}
                  />
                  <AppButton
                    title={showSkeletonPreview ? 'إخفاء Skeletons' : 'عرض Content Skeletons'}
                    variant="outline"
                    size="sm"
                    onPress={() => setShowSkeletonPreview((v) => !v)}
                  />
                </View>
              </AppCard>

              {showSkeletonPreview ? (
                <View style={{ gap: spacing.md }}>
                  <AppSkeletonKpiRow count={3} />
                  <AppSkeletonPosCatalog columns={twoCol ? 3 : 2} count={3} />
                  <AppSkeletonDashboard />
                </View>
              ) : null}

              <AppBanner
                tone="warning"
                icon="wifi-off"
                message="وضع عدم الاتصال التجريبي — 3 فواتير محفوظة محليًا بانتظار استعادة الشبكة."
                actionLabel="مزامنة الآن"
                onAction={() => toast.show('بدء فحص قائمة المزامنة', 'info')}
              />

              <AppInlineAlert
                tone="info"
                message="تُحفظ أسعار التكلفة التاريخية لكل فاتورة وقت البيع لضمان دقة تقارير COGS."
              />

              <View style={twoCol ? styles.twoColRow : styles.stackCol}>
                <AppCard style={{ flex: 1 }}>
                  <AppEmptyState
                    kind="no-search"
                    title="لا توجد أصناف مطابقة"
                    message="جرّب مسح فلاتر التصنيف أو البحث بكلمة مفتاحية أقصر."
                    ctaLabel="إعادة ضبط الفلاتر"
                    onCtaPress={() => toast.show('تمت إعادة ضبط الفلاتر', 'info')}
                  />
                </AppCard>
                <AppCard style={{ flex: 1 }}>
                  <AppErrorState
                    title="تعذر تحديث التقرير اللحظي"
                    message="انتهت مهلة الاتصال بالخادم المؤقت. البيانات المحفوظة آمنة ولم تتأثر."
                    onRetry={() => toast.success('تمت إعادة المحاولة بنجاح')}
                  />
                </AppCard>
              </View>
            </View>
          ) : null}

          {/* 5. FINANCIAL METRICS, CHARTS & RESTAURANT OPERATIONAL CARDS */}
          {showSection('operations') ? (
            <View style={styles.sectionBlock}>
              <AppSectionHeader title="8. المؤشرات المالية، الرسوم البيانية، وبطاقات التشغيل (Finance, POS, Dining & KDS)" />
              <View style={twoCol ? styles.twoColRow : styles.stackCol}>
                <MetricBlock
                  style={{ flex: 1 }}
                  level="A"
                  label="صافي مبيعات اليوم"
                  value={25640.5}
                  currency="ج.م"
                  delta="+14.2%"
                  deltaUp
                  tone="positive"
                />
                <MetricBlock
                  style={{ flex: 1 }}
                  level="B"
                  label="إجمالي المصروفات التشغيلية"
                  value={4180}
                  currency="ج.م"
                  delta="-3.1%"
                  deltaUp={false}
                  tone="negative"
                />
                <MetricBlock
                  style={{ flex: 1 }}
                  level="B"
                  label="مؤشر غير متاح (بدون تصفير مضلل)"
                  value={null as unknown as string}
                  hint="يميز بين القيمة غير المتاحة والصفر الفعلي"
                  icon="account-balance"
                  tone="info"
                />
              </View>

              <RevenueTrendChart
                days={SAMPLE_TREND_DAYS}
                revenue={SAMPLE_TREND_VALUES}
                title="اتجاه صافي الإيرادات (اضغط على أي عمود للتفاصيل)"
                hint="معاينة حية لمخطط MADAR SIGNATURE التفاعلي"
              />

              <DashboardDonutChart
                title="توزيع وسائل الدفع"
                centerLabel="إجمالي التحصيل"
                centerValue="25,640 ج.م"
                data={[
                  { label: 'نقدي (Cash)', value: 13400, color: c.chartPrimary },
                  { label: 'بطاقات بنكية (Visa)', value: 8940, color: c.chartSecondary },
                  { label: 'محافظ و InstaPay', value: 3300, color: c.chartTertiary },
                ]}
              />

              {/* Operational Cards: POS Product + Dining Table + Kitchen Ticket */}
              <View style={twoCol ? styles.twoColRow : styles.stackCol}>
                {/* POS Product Card */}
                <AppCard style={{ flex: 1 }}>
                  <View style={{ gap: spacing.sm }}>
                    <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between' }}>
                      <AppBadge label="متوفر • 34" tone="success" dot />
                      <AppBadge label="مطبخ الشواية" tone="neutral" />
                    </View>
                    <AppText style={{ fontFamily: fonts.bold, fontSize: typography.cardTitle, color: c.text, ...textStart }}>
                      {productName}
                    </AppText>
                    <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.xs }}>
                      <FinancialValue amount={Number(priceValue) || 185} currency="ج.م" level="large" align="start" />
                      <Pressable
                        onPress={() => {
                          setCartQty((q) => q + 1);
                          toast.success('أُضيف الصنف إلى السلة');
                        }}
                        accessibilityRole="button"
                        accessibilityLabel="إضافة للسلة"
                        style={[styles.posAddBtn, { backgroundColor: c.accent }]}
                      >
                        <AppIcon name="add" size={18} color={c.onPrimary} weight="bold" />
                      </Pressable>
                    </View>
                  </View>
                </AppCard>

                {/* Dining Table Card */}
                <AppCard style={{ flex: 1 }}>
                  <View style={{ gap: spacing.sm }}>
                    <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between' }}>
                      <AppText style={{ fontFamily: fonts.extraBold, fontSize: typography.h4, color: c.text }}>
                        طاولة T-04
                      </AppText>
                      <AppBadge label="مشغولة • 22 د" tone="warning" dot />
                    </View>
                    <AppText style={{ color: c.textMuted, fontSize: typography.small, ...textStart }}>
                      الصالة الرئيسية • 4 ضيوف • الكابتن: أحمد
                    </AppText>
                    <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between' }}>
                      <FinancialValue amount={640} currency="ج.م" level="value" align="start" />
                      <AppButton title="فتح الطلب" size="sm" variant="secondary" onPress={() => toast.show('فتح طاولة T-04', 'info')} />
                    </View>
                  </View>
                </AppCard>

                {/* Kitchen KDS Ticket Card */}
                <AppCard style={{ flex: 1 }}>
                  <View style={{ gap: spacing.sm }}>
                    <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, flexWrap: 'wrap' }}>
                      <AppText numeric style={{ fontFamily: fonts.bold, fontSize: typography.cardTitle, color: c.text }}>
                        KDS • 1084
                      </AppText>
                      <AppBadge
                        label={ticketState === 'ready' ? 'جاهز للتقديم' : 'قيد التحضير • 06:14'}
                        tone={ticketState === 'ready' ? 'success' : 'warning'}
                        solid
                      />
                    </View>
                    <AppText style={{ color: c.text, fontSize: typography.body, fontFamily: fonts.medium, ...textStart }}>
                      2× برجر سيجنتشر مدخن (بدون بصل)
                    </AppText>
                    <AppButton
                      title={ticketState === 'ready' ? 'إعادة للتحضير' : 'تم التحضير — جاهز'}
                      variant={ticketState === 'ready' ? 'secondary' : 'success'}
                      size="sm"
                      fullWidth
                      onPress={() => setTicketState((s) => (s === 'ready' ? 'preparing' : 'ready'))}
                    />
                  </View>
                </AppCard>
              </View>

              {/* Dense List Rows */}
              <MadarSurface padded={false}>
                <EntityRow
                  primary="قهوة مختصة إثيوبي V60"
                  secondary="مشروبات ساخنة • SKU-4012"
                  meta="المخزون: 48 كوب"
                  amount={95}
                  currency="ج.م"
                  badgeLabel="نشط"
                  badgeTone="success"
                  fallback={<AppIcon name="restaurant-menu" size={18} color={c.accent} />}
                  onPress={() => toast.show('صف صنف EntityRow', 'info')}
                  showDivider
                />
                <FinancialRow
                  primary="توريد نقدية مبيعات الوردية الصباحية"
                  secondary="الخزينة الرئيسية • قيد #FIN-8821"
                  amount={14250}
                  currency="ج.م"
                  amountTone="positive"
                  amountPrefix="+"
                  onPress={() => toast.show('صف مالي FinancialRow', 'info')}
                  showDivider
                />
                <OperationalRow
                  primary="طلب توصيل #DLV-9034 — المعادي"
                  secondary="السائق: محمود حسن • الدفع عند الاستلام"
                  elapsed="منذ 14 دقيقة"
                  statusLabel="في الطريق"
                  statusTone="info"
                  amount={435}
                  currency="ج.م"
                  onPress={() => toast.show('صف تشغيلي OperationalRow', 'info')}
                  showDivider={false}
                />
              </MadarSurface>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <AppBottomSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="معاينة النافذة السفلية التفاعلية"
        subtitle="تدعم السحب للإغلاق على الهاتف وتتحول إلى حوار وسطي أنيق على الأجهزة اللوحية."
        size="form"
        footer={
          <View style={{ ...flexRow, justifyContent: 'flex-end', gap: spacing.sm }}>
            <AppButton title="إغلاق" variant="secondary" onPress={() => setSheetOpen(false)} />
            <AppButton
              title="حفظ المعاينة"
              variant="primary"
              onPress={() => {
                setSheetOpen(false);
                toast.success('تم حفظ إعدادات المعاينة');
              }}
            />
          </View>
        }
      >
        <MadarSurface padded={false}>
          <DenseRow primary="الفرع النشط" secondary="الفرع الرئيسي — مدينة نصر" showDivider />
          <DenseRow primary="حالة الطابعة الحرارية" secondary="متصلة — 80mm ESC/POS" showDivider={false} />
        </MadarSurface>
      </AppBottomSheet>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: spacing.xxxl,
  },
  frame: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.lg,
  },
  controlsGrid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  controlCol: {
    flex: 1,
    minWidth: 236,
    gap: spacing.xs,
  },
  controlCaption: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.bold,
  },
  directionBadges: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
    marginTop: spacing.xs,
  },
  sectionBlock: {
    gap: spacing.md,
  },
  swatchGrid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  swatchCard: {
    minWidth: 136,
    flex: 1,
    minHeight: 58,
    borderRadius: radius.card,
    borderWidth: 1,
    padding: spacing.md,
    justifyContent: 'flex-end',
  },
  swatchLabel: {
    fontSize: typography.caption,
    fontFamily: fonts.bold,
  },
  iconShowcaseRow: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  iconTile: {
    width: 68,
    height: 62,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  buttonRow: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  twoColRow: {
    ...flexRow,
    alignItems: 'stretch',
    gap: spacing.md,
  },
  stackCol: {
    gap: spacing.md,
  },
  posAddBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
