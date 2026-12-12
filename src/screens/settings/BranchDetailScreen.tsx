import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { branchesManageAPI } from '@/api/branchesManage';
import { ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppIcon, AppSectionHeader } from '@/components/ui';
import { DenseRow, MadarSection, MadarSurface, MetricBlock } from '@/components/madar';
import { AppErrorState, AppLoadingState } from '@/components/feedback';
import { resolveReportKpiBasis } from '@/screens/reports/ReportSummaryCards';
import { useBranchPrintSummary } from '@/hooks/useBranchPrintSummary';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { hasFeature } from '@/utils/permissions';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { numberText } from '@/utils/format';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { flexRow, textStart } from '@/constants/layout';
import type { BranchManageRow, BranchSummary } from '@/types/branches';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MoreStackParamList } from '@/types/navigation';

type Props = NativeStackScreenProps<MoreStackParamList, 'BranchDetail'>;

function SettingRowIcon({ icon }: { icon: string }) {
  const c = useColors();
  return (
    <View
      style={[
        styles.iconWell,
        { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle },
      ]}
    >
      <AppIcon name={icon} size={18} color={c.accent} weight="duotone" />
    </View>
  );
}

export function BranchDetailScreen({ route, navigation }: Props) {
  const id = String(route.params?.id ?? '');
  const c = useColors();
  const { width } = useWindowDimensions();
  const isTablet = width >= 680;
  const user = useAuthStore((s) => s.user);
  const multiRegisterFeature = hasFeature(user, 'multi_register');
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const switchBranch = useBranchStore((s) => s.switchBranch);
  const printSummary = useBranchPrintSummary(id);

  const [branch, setBranch] = useState<BranchManageRow | null>(null);
  const [summary, setSummary] = useState<BranchSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, sRes] = await Promise.all([
        branchesManageAPI.get(id),
        branchesManageAPI.summary(id).catch(() => null),
      ]);
      setBranch(extractData<BranchManageRow>(bRes) ?? null);
      setSummary(sRes ? extractData<BranchSummary>(sRes) ?? null : null);
      setError(null);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const isActivePos = activeBranch?.id === id;
  const statusLabel = branch?.status === 'inactive' ? 'غير نشط' : 'نشط';
  const isMultiRegister = branch?.register_mode === 'multi_register';
  const kpiBasis = resolveReportKpiBasis(4, width);

  const statusLine = printSummary.loading
    ? 'جاري تحميل حالة الطباعة…'
    : [
        printSummary.hasDefaultReceipt
          ? `إيصال: \u2068${printSummary.defaultReceiptName}\u2069`
          : 'لم تُحدَّد طابعة إيصال',
        printSummary.autoPrintReceipt ? 'طباعة تلقائية' : 'طباعة يدوية',
        printSummary.enableKitchenPrint ? 'طباعة مطبخ مفعلة' : 'مطبخ غير مفعل',
        `\u2066${printSummary.printerCount}\u2069 طابعة`,
      ].join(' · ');

  if (loading && !branch) {
    return (
      <ListScreenLayout title="فرع" onBack={navigation.goBack}>
        <AppLoadingState message="جاري التحميل…" />
      </ListScreenLayout>
    );
  }

  if (error && !branch) {
    return (
      <ListScreenLayout title="فرع" onBack={navigation.goBack}>
        <AppErrorState message={error} onRetry={() => void load()} />
      </ListScreenLayout>
    );
  }

  const settingRows = [
    {
      key: 'info',
      icon: 'store',
      primary: 'بيانات الفرع',
      secondary: 'الاسم، الكود، المخزن الافتراضي، والخزينة',
      onPress: () => navigation.navigate('BranchForm', { id }),
    },
    {
      key: 'pos',
      icon: 'payments',
      primary: 'إعدادات POS',
      secondary: 'العملة، الضريبة، رسوم الخدمة، الخصومات، وطرق الدفع',
      onPress: () => navigation.navigate('BranchPosSettings', { id }),
    },
    ...((multiRegisterFeature || isMultiRegister)
      ? [
          {
            key: 'registers',
            icon: 'devices',
            primary: 'أجهزة الكاشير',
            secondary: 'إدارة أجهزة البيع والربط بالأدراج النقدية والجلسات',
            onPress: () => navigation.navigate('BranchRegisters', { id, name: branch?.name }),
          },
        ]
      : []),
    ...(multiRegisterFeature && !isMultiRegister
      ? [
          {
            key: 'upgrade',
            icon: 'system-update',
            primary: 'ترقية تعدد الأجهزة',
            secondary: 'معالج تجهيز الأجهزة والأدراج المستقلة للفرع',
            onPress: () => navigation.navigate('BranchMultiRegisterUpgrade', { id, name: branch?.name }),
          },
        ]
      : []),
    ...((multiRegisterFeature || isMultiRegister)
      ? [
          {
            key: 'cutover',
            icon: 'swap-horiz',
            primary: 'تبديل وضع أجهزة الكاشير',
            secondary: 'فحص الجاهزية التشغيلية وسجل التحولات',
            onPress: () => navigation.navigate('MultiRegisterCutover', { id, name: branch?.name }),
          },
        ]
      : []),
    {
      key: 'print',
      icon: 'print',
      primary: 'الطباعة والإيصالات',
      secondary: statusLine,
      onPress: () => navigation.navigate('BranchPrintHub', { id }),
    },
  ];

  const detailItems: Array<{ label: string; value: string }> = branch
    ? [
        { label: 'الموقع', value: branch.location ?? '—' },
        { label: 'العنوان', value: branch.address ?? '—' },
        { label: 'الهاتف', value: branch.contact_info?.phone ?? branch.phone ?? '—' },
        { label: 'البريد الإلكتروني', value: branch.contact_info?.email ?? branch.email ?? '—' },
        { label: 'المخزن الافتراضي', value: branch.default_warehouse?.name ?? branch.warehouse?.name ?? '—' },
        { label: 'الخزينة الافتراضية', value: branch.default_vault?.name ?? branch.vault?.name ?? '—' },
        { label: 'عدد المخازن', value: numberText(branch.warehouses_count ?? branch.warehouses?.length ?? 0) },
        { label: 'عدد الخزائن', value: numberText(branch.vaults_count ?? branch.vaults?.length ?? 0) },
        { label: 'صالات الطعام', value: numberText(branch.dining_halls_count ?? branch.dining_halls?.length ?? 0) },
        { label: 'الطاولات', value: numberText(branch.dining_tables_count ?? 0) },
        { label: 'الأقسام', value: numberText(branch.sections_count ?? branch.sections?.length ?? 0) },
        { label: 'الموظفون', value: numberText(branch.users_count ?? 0) },
      ]
    : [];

  return (
    <ListScreenLayout
      title={branch?.name ? `\u2068${branch.name}\u2069` : 'فرع'}
      subtitle={`${branch?.code ? `\u2066${branch.code}\u2069 · ` : ''}${statusLabel}`}
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
      hero={{
        eyebrow: 'إدارة الفرع',
        title: branch?.name ? `\u2068${branch.name}\u2069` : 'فرع',
        subtitle: statusLine,
        compact: true,
      }}
    >
      <ScrollView
        contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xxl }}
        showsVerticalScrollIndicator={false}
      >
        <MadarSurface style={styles.contextCard}>
          <View style={styles.contextRow}>
            <View style={{ ...flexRow, flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs + 2, flex: 1 }}>
              <AppBadge label={statusLabel} tone={branch?.status === 'inactive' ? 'warning' : 'success'} dot />
              {branch?.is_main ? <AppBadge label="فرع رئيسي" tone="info" /> : null}
              <AppBadge
                label={isMultiRegister ? 'وضع الأدراج المتعددة' : 'وضع الدرج المشترك'}
                tone={isMultiRegister ? 'info' : 'neutral'}
              />
              {isActivePos ? (
                <AppBadge label="الفرع النشط في POS" tone="success" dot />
              ) : null}
            </View>

            {!isActivePos ? (
              <AppButton
                title="تفعيل كفرع POS النشط"
                variant="primary"
                size="sm"
                leftIcon="check-circle"
                onPress={() => void switchBranch(id)}
              />
            ) : null}
          </View>
        </MadarSurface>

        {summary ? (
          <View style={styles.kpiGrid}>
            <MetricBlock
              label="مبيعات اليوم"
              value={Number(summary.today_sales ?? 0)}
              currency="ج.م"
              level="C"
              tone="positive"
              style={{ flexBasis: kpiBasis, flexGrow: 1, minWidth: isTablet ? 168 : 138 }}
            />
            <MetricBlock
              label="طلبات اليوم"
              value={`\u2066${numberText(summary.today_orders ?? 0)}\u2069`}
              level="C"
              tone="info"
              style={{ flexBasis: kpiBasis, flexGrow: 1, minWidth: isTablet ? 168 : 138 }}
            />
            <MetricBlock
              label="مبيعات الشهر"
              value={Number(summary.month_sales ?? 0)}
              currency="ج.م"
              level="C"
              style={{ flexBasis: kpiBasis, flexGrow: 1, minWidth: isTablet ? 168 : 138 }}
            />
            <MetricBlock
              label="قيمة المخزون"
              value={Number(summary.inventory_value ?? 0)}
              currency="ج.م"
              level="C"
              style={{ flexBasis: kpiBasis, flexGrow: 1, minWidth: isTablet ? 168 : 138 }}
            />
          </View>
        ) : null}

        <View style={{ gap: spacing.sm }}>
          <AppSectionHeader title="الإعدادات التشغيلية للفرع" />
          <MadarSurface padded={false}>
            {settingRows.map((item, idx) => (
              <DenseRow
                key={item.key}
                leading={<SettingRowIcon icon={item.icon} />}
                primary={item.primary}
                secondary={item.secondary}
                onPress={item.onPress}
                showDivider={idx < settingRows.length - 1}
              />
            ))}
          </MadarSurface>
        </View>

        {branch ? (
          <MadarSection
            title="بيانات وهيكل الفرع"
            action={
              <AppButton
                title={showDetails ? 'إخفاء التفاصيل' : 'عرض تفاصيل الفرع'}
                variant="secondary"
                size="sm"
                onPress={() => setShowDetails((v) => !v)}
              />
            }
          >
            {showDetails ? (
              <MadarSurface style={{ gap: spacing.md }}>
                <View style={isTablet ? styles.detailsGrid : styles.detailsStack}>
                  {detailItems.map((cell) => (
                    <View
                      key={cell.label}
                      style={[
                        styles.detailCell,
                        isTablet ? styles.detailCellTablet : null,
                        { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle },
                      ]}
                    >
                      <AppTextFallback label={cell.label} value={cell.value} />
                    </View>
                  ))}
                </View>

                {(branch.warehouses && branch.warehouses.length > 0) ||
                (branch.vaults && branch.vaults.length > 0) ||
                (branch.dining_halls && branch.dining_halls.length > 0) ||
                (branch.sections && branch.sections.length > 0) ? (
                  <View style={[styles.relationsWrap, { borderColor: c.borderSubtle }]}>
                    {branch.warehouses && branch.warehouses.length > 0 ? (
                      <DenseRow
                        primary="المخازن المرتبطة"
                        secondary={branch.warehouses.map((w) => `\u2068${w.name}\u2069 (\u2066${w.code}\u2069)`).join(' · ')}
                        showDivider={Boolean(
                          (branch.vaults && branch.vaults.length > 0) ||
                            (branch.dining_halls && branch.dining_halls.length > 0) ||
                            (branch.sections && branch.sections.length > 0),
                        )}
                      />
                    ) : null}
                    {branch.vaults && branch.vaults.length > 0 ? (
                      <DenseRow
                        primary="الخزائن المرتبطة"
                        secondary={branch.vaults.map((v) => `\u2068${v.name}\u2069`).join(' · ')}
                        showDivider={Boolean(
                          (branch.dining_halls && branch.dining_halls.length > 0) ||
                            (branch.sections && branch.sections.length > 0),
                        )}
                      />
                    ) : null}
                    {branch.dining_halls && branch.dining_halls.length > 0 ? (
                      <DenseRow
                        primary="صالات الطعام"
                        secondary={branch.dining_halls
                          .map((h) => `\u2068${h.name}\u2069 (\u2066${h.tables?.length ?? 0}\u2069)`)
                          .join(' · ')}
                        showDivider={Boolean(branch.sections && branch.sections.length > 0)}
                      />
                    ) : null}
                    {branch.sections && branch.sections.length > 0 ? (
                      <DenseRow
                        primary="أقسام الفرع"
                        secondary={branch.sections.map((s) => `\u2068${s.name}\u2069`).join(' · ')}
                        showDivider={false}
                      />
                    ) : null}
                  </View>
                ) : null}
              </MadarSurface>
            ) : null}
          </MadarSection>
        ) : null}
      </ScrollView>
    </ListScreenLayout>
  );
}

import { AppText } from '@/components/ui/AppText';

function AppTextFallback({ label, value }: { label: string; value: string }) {
  const c = useColors();
  return (
    <View style={{ gap: 4 }}>
      <AppText style={[styles.detailLabel, { color: c.textMuted }]}>{label}</AppText>
      <AppText style={[styles.detailValue, { color: c.text }]} numberOfLines={2}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  iconWell: {
    width: 38,
    height: 38,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  contextCard: {
    paddingVertical: spacing.md,
  },
  contextRow: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  kpiGrid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  detailsGrid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  detailsStack: {
    gap: spacing.sm,
  },
  detailCell: {
    padding: spacing.md,
    borderRadius: radius.control,
    borderWidth: 1,
  },
  detailCellTablet: {
    flexBasis: '31.5%',
    flexGrow: 1,
    minWidth: 180,
  },
  detailLabel: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.medium,
  },
  detailValue: {
    ...textStart,
    fontSize: typography.body,
    fontFamily: fonts.bold,
  },
  relationsWrap: {
    borderWidth: 1,
    borderRadius: radius.control,
    overflow: 'hidden',
  },
});
